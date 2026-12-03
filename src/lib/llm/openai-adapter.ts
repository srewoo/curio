import { z } from 'zod';
import { PROVIDERS } from '@/config/providers';
import type { ChatRequest, LlmMessage, VisionRequest } from '@/types/messages';
import { cleanSources } from './web-sources';
import { AdapterError, postOk, statusToCode, type DeltaHandler, type LlmResult, type ProviderAdapter } from './provider';
import { readSse } from './sse';
import { chatParams, isReasoningModel, responsesParams } from './openai-params';

// OpenAI Chat Completions adapter. Responses are zod-validated (CLAUDE.md §2).
const BASE = PROVIDERS.openai.apiBase;

const responseSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
  usage: z
    .object({ prompt_tokens: z.number(), completion_tokens: z.number() })
    .optional(),
});

function toMessages(system: string, messages: readonly LlmMessage[]): unknown[] {
  return [{ role: 'system', content: system }, ...messages.filter((m) => m.role !== 'system')];
}

// A reasoning model that spends its whole allowance thinking returns an empty
// answer. Fail clearly (no retry: same request, same outcome) rather than show
// a blank reply; a safety review then fails closed.
function assertAnswered(body: unknown, text: string): void {
  const model = (body as { model?: string }).model ?? '';
  if (!text && isReasoningModel(model)) throw new AdapterError('unknown', 'The model ran out of room before answering.');
}

async function call(apiKey: string, body: unknown): Promise<LlmResult> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AdapterError('network', 'Could not reach OpenAI.');
  }
  if (!res.ok) throw new AdapterError(statusToCode(res.status), `OpenAI error ${res.status}.`);
  const parsed = responseSchema.safeParse(await res.json());
  if (!parsed.success) throw new AdapterError('unknown', 'Unexpected OpenAI response shape.');
  const text = (parsed.data.choices[0]?.message.content ?? '').trim();
  assertAnswered(body, text);
  return {
    text,
    usage: {
      inputTokens: parsed.data.usage?.prompt_tokens ?? 0,
      outputTokens: parsed.data.usage?.completion_tokens ?? 0,
    },
  };
}

const chunkSchema = z.object({
  choices: z.array(z.object({ delta: z.object({ content: z.string().nullish() }).partial().optional() })).optional(),
  usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }).nullish(),
});

// Shared by OpenAI-compatible APIs (OpenRouter): accumulate delta.content and
// take usage from the final chunk.
export async function readChatCompletionStream(res: Response, onDelta: DeltaHandler): Promise<LlmResult> {
  let text = '';
  let usage = { inputTokens: 0, outputTokens: 0 };
  await readSse(res, (data) => {
    const c = chunkSchema.safeParse(data);
    if (!c.success) return;
    const piece = c.data.choices?.[0]?.delta?.content;
    if (piece) {
      text += piece;
      onDelta(piece);
    }
    if (c.data.usage) usage = { inputTokens: c.data.usage.prompt_tokens, outputTokens: c.data.usage.completion_tokens };
  });
  return { text: text.trim(), usage };
}

function chatBody(req: ChatRequest): Record<string, unknown> {
  return {
    model: req.model,
    ...chatParams(req.model, req.maxTokens ?? 1024, req.temperature ?? 0.3),
    messages: toMessages(req.system, req.messages),
  };
}

const responsesSchema = z.object({
  output: z.array(
    z.object({
      type: z.string(),
      content: z
        .array(
          z.object({
            type: z.string(),
            text: z.string().optional(),
            annotations: z.array(z.object({ type: z.string(), url: z.string().optional(), title: z.string().nullish() })).nullish(),
          }),
        )
        .optional(),
    }),
  ),
  usage: z.object({ input_tokens: z.number(), output_tokens: z.number() }).nullish(),
});

export const openaiAdapter: ProviderAdapter = {
  // Responses API with the built-in web_search tool.
  async webSearch(apiKey, req): Promise<LlmResult> {
    const res = await postOk(
      `${BASE}/v1/responses`,
      {
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: req.model,
          instructions: req.system,
          input: req.question,
          tools: [{ type: 'web_search' }],
          ...responsesParams(req.model, req.maxTokens ?? 1024),
        }),
      },
      'OpenAI',
    );
    const parsed = responsesSchema.safeParse(await res.json());
    if (!parsed.success) throw new AdapterError('unknown', 'Unexpected OpenAI response shape.');
    const parts = parsed.data.output.filter((o) => o.type === 'message').flatMap((o) => o.content ?? []);
    return {
      text: parts.filter((p) => p.type === 'output_text').map((p) => p.text ?? '').join('').trim(),
      usage: { inputTokens: parsed.data.usage?.input_tokens ?? 0, outputTokens: parsed.data.usage?.output_tokens ?? 0 },
      sources: cleanSources(parts.flatMap((p) => p.annotations ?? []).filter((a) => a.type === 'url_citation')),
    };
  },

  async chatStream(apiKey, req, onDelta): Promise<LlmResult> {
    let res: Response;
    try {
      res = await postOk(
        `${BASE}/v1/chat/completions`,
        {
          headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ ...chatBody(req), stream: true, stream_options: { include_usage: true } }),
        },
        'OpenAI',
      );
    } catch (err) {
      // Some reasoning models (e.g. o3) only stream for verified organisations
      // and answer 400. Nothing has been shown yet, so answer without streaming.
      if (!(err instanceof AdapterError) || err.code !== 'unknown' || !isReasoningModel(req.model)) throw err;
      const full = await call(apiKey, chatBody(req));
      onDelta(full.text);
      return full;
    }
    const out = await readChatCompletionStream(res, onDelta);
    assertAnswered({ model: req.model }, out.text);
    return out;
  },

  async chat(apiKey, req: ChatRequest): Promise<LlmResult> {
    return call(apiKey, chatBody(req));
  },

  async vision(apiKey, req: VisionRequest): Promise<LlmResult> {
    return call(apiKey, {
      model: req.model,
      ...chatParams(req.model, req.maxTokens ?? 2048, undefined),
      messages: [
        { role: 'system', content: req.system },
        {
          role: 'user',
          content: [
            { type: 'text', text: req.prompt },
            {
              type: 'image_url',
              image_url: { url: `data:${req.image.mimeType};base64,${req.image.dataBase64}` },
            },
          ],
        },
      ],
    });
  },

  // Free and model-agnostic: confirms the key AND that it can use this model,
  // without a chat call (reasoning models can't answer in 1 token).
  async validateKey(apiKey, model): Promise<void> {
    let res: Response;
    try {
      res = await fetch(`${BASE}/v1/models/${encodeURIComponent(model)}`, { headers: { authorization: `Bearer ${apiKey}` } });
    } catch {
      throw new AdapterError('network', 'Could not reach OpenAI.');
    }
    // 404 = this key can't use that model (not a bad key).
    if (!res.ok) throw new AdapterError(statusToCode(res.status), res.status === 404 ? `This key can't use ${model}.` : `OpenAI error ${res.status}.`);
  },
};
