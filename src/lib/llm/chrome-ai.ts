import type { BrokerError, BrokerRequest, BrokerResponse, ChatRequest, LlmUsage } from '@/types/messages';

// Chrome's built-in model (Gemini Nano) via the Prompt API. Runs on this
// device inside the Curio window — no API key, no network after the one-time
// model download, no per-token cost. It bypasses the service-worker broker
// (which exists to keep API keys out of the page; there is no key here).
// Limits: English output only, a small context window, no web search.

export type ChromeAiStatus = LanguageModelAvailability | 'unsupported';

export const CHROME_AI_LANGS = ['en'] as const;
const OUTPUT_RESERVE_TOKENS = 1024; // room left for the answer
const CHARS_PER_TOKEN = 4;

export function languageModel(): LanguageModelStatic | undefined {
  return (globalThis as { LanguageModel?: LanguageModelStatic }).LanguageModel;
}

const textIO = {
  expectedInputs: [{ type: 'text', languages: CHROME_AI_LANGS }],
  expectedOutputs: [{ type: 'text', languages: CHROME_AI_LANGS }],
} as const;
const imageIO = {
  expectedInputs: [{ type: 'text', languages: CHROME_AI_LANGS }, { type: 'image' }],
  expectedOutputs: [{ type: 'text', languages: CHROME_AI_LANGS }],
} as const;

export async function chromeAiStatus(images = false): Promise<ChromeAiStatus> {
  const lm = languageModel();
  if (!lm) return 'unsupported';
  try {
    return await lm.availability(images ? imageIO : textIO);
  } catch {
    return 'unavailable';
  }
}

// Download (if needed) and warm the model. Must be called from a click: Chrome
// only starts the download with user activation.
export async function prepareChromeAi(onProgress?: (fraction: number) => void): Promise<boolean> {
  const lm = languageModel();
  if (!lm) return false;
  try {
    const s = await lm.create({ ...textIO, monitor: (m) => m.addEventListener('downloadprogress', (e) => onProgress?.(e.loaded)) });
    s.destroy();
    return true;
  } catch (err) {
    console.warn('[Curio] Chrome built-in AI could not be prepared', err);
    return false;
  }
}

export function mapChromeAiError(err: unknown): BrokerError {
  const name = err instanceof DOMException || err instanceof Error ? err.name : '';
  if (name === 'QuotaExceededError') return { code: 'blocked', message: "That was too long for Chrome's built-in model." };
  if (name === 'NotAllowedError') return { code: 'no_key', message: "Chrome's built-in model needs to be set up in Settings first." };
  if (name === 'NotSupportedError') return { code: 'unknown', message: "Chrome's built-in model can't do that here." };
  return { code: 'server', message: "Chrome's built-in model had a problem. Please try again." };
}

export const estimateUsage = (input: string, output: string): LlmUsage => ({
  inputTokens: Math.ceil(input.length / CHARS_PER_TOKEN),
  outputTokens: Math.ceil(output.length / CHARS_PER_TOKEN),
});

// Extensions must set temperature and topK together (or neither).
async function sampling(lm: LanguageModelStatic, temperature?: number): Promise<{ temperature?: number; topK?: number }> {
  if (temperature === undefined || !lm.params) return {};
  const p = await lm.params().catch(() => null);
  if (!p) return {};
  return { temperature: Math.min(Math.max(temperature, 0), p.maxTemperature), topK: p.defaultTopK };
}

// System + earlier turns become the session's initial prompts; the last user
// turn is what we prompt with (and what gets trimmed if it doesn't fit).
export function splitChat(req: ChatRequest): { initial: LanguageModelMessage[]; last: string } {
  const msgs = [...req.messages];
  const lastIdx = msgs.map((m) => m.role).lastIndexOf('user');
  const last = lastIdx >= 0 ? msgs.splice(lastIdx, 1)[0]!.content : '';
  const initial: LanguageModelMessage[] = [
    { role: 'system', content: req.system },
    ...msgs.filter((m) => m.role !== 'system').map((m) => ({ role: m.role, content: m.content })),
  ];
  return { initial, last };
}

const measure = (s: LanguageModelSession, input: string): Promise<number> | null =>
  s.measureContextUsage?.(input) ?? s.measureInputUsage?.(input) ?? null;
const room = (s: LanguageModelSession): number | null => {
  const window = s.contextWindow ?? s.inputQuota;
  const used = s.contextUsage ?? s.inputUsage ?? 0;
  return window === undefined ? null : window - used - OUTPUT_RESERVE_TOKENS;
};

// Shrink a prompt to `ratio` of its length without losing the question: the
// chapter block (<<<…>>> … <<<END_…>>>) is cut from its tail, since its
// best-ranked chunks come first; prompts without one lose their middle.
export function shrink(text: string, ratio: number): string {
  const end = text.lastIndexOf('<<<END_');
  const cut = Math.max(0, Math.floor(text.length * (1 - ratio)));
  if (end > 0) {
    const head = text.slice(0, Math.max(0, end - cut));
    return `${head}\n[…more of the chapter left out…]\n${text.slice(end)}`;
  }
  const keep = Math.max(0, text.length - cut);
  return `${text.slice(0, Math.ceil(keep / 2))}\n[…]\n${text.slice(text.length - Math.floor(keep / 2))}`;
}

export async function fitPrompt(s: LanguageModelSession, text: string): Promise<string> {
  let out = text;
  for (let i = 0; i < 4; i++) {
    const free = room(s);
    const need = await (measure(s, out) ?? Promise.resolve(null));
    if (free === null || need === null || need <= free) return out;
    out = shrink(out, Math.max(0.05, (free / need) * 0.9));
  }
  return out;
}

function base64ToBlob(b64: string, mimeType: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

async function readStream(stream: ReadableStream<string>, onDelta: (d: string) => void): Promise<string> {
  const reader = stream.getReader();
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text;
    // Chrome has shipped both cumulative and delta chunks; handle either.
    const delta = value.startsWith(text) ? value.slice(text.length) : value;
    text += delta;
    if (delta) onDelta(delta);
  }
}

async function runChat(lm: LanguageModelStatic, req: ChatRequest, onDelta?: (d: string) => void): Promise<BrokerResponse> {
  const { initial, last } = splitChat(req);
  const session = await lm.create({ ...textIO, ...(await sampling(lm, req.temperature)), initialPrompts: initial });
  try {
    const input = await fitPrompt(session, last);
    const text = onDelta ? await readStream(session.promptStreaming(input), onDelta) : await session.prompt(input);
    return { ok: true, text: text.trim(), usage: estimateUsage(req.system + input, text) };
  } finally {
    session.destroy();
  }
}

export async function runChromeAi(req: BrokerRequest, onDelta?: (d: string) => void): Promise<BrokerResponse> {
  const lm = languageModel();
  if (!lm) return { ok: false, error: { code: 'unknown', message: "This version of Chrome doesn't have a built-in AI model." } };
  try {
    if (req.kind === 'validateKey') {
      const status = await chromeAiStatus();
      return status === 'available'
        ? { ok: true, text: '', usage: { inputTokens: 0, outputTokens: 0 } }
        : { ok: false, error: { code: 'no_key', message: "Chrome's built-in model isn't downloaded yet." } };
    }
    if (req.kind === 'listModels') return { ok: true, text: '', usage: { inputTokens: 0, outputTokens: 0 }, models: [] };
    if (req.kind === 'webSearch') return { ok: false, error: { code: 'unknown', message: "Chrome's built-in model can't search the web." } };
    if (req.kind === 'chat') return await runChat(lm, req, onDelta);
    const session = await lm.create({ ...imageIO, initialPrompts: [{ role: 'system', content: req.system }] });
    try {
      const content: LanguageModelContentPart[] = [
        { type: 'text', value: req.prompt },
        { type: 'image', value: base64ToBlob(req.image.dataBase64, req.image.mimeType) },
      ];
      const text = await session.prompt([{ role: 'user', content }]);
      return { ok: true, text: text.trim(), usage: estimateUsage(req.system + req.prompt, text) };
    } finally {
      session.destroy();
    }
  } catch (err) {
    console.warn('[Curio] Chrome built-in AI call failed', err);
    return { ok: false, error: mapChromeAiError(err) };
  }
}
