import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChatRequest } from '@/types/messages';
import { chromeAiStatus, estimateUsage, fitPrompt, mapChromeAiError, runChromeAi, shrink, splitChat } from './chrome-ai';

type G = { LanguageModel?: unknown };
const setLM = (lm: unknown): void => {
  (globalThis as G).LanguageModel = lm;
};
afterEach(() => {
  delete (globalThis as G).LanguageModel;
});

function fakeSession(reply: string, window = 10_000) {
  return {
    prompt: vi.fn(async () => reply),
    promptStreaming: vi.fn(() => new ReadableStream<string>({
      start(c) {
        c.enqueue('Hel');
        c.enqueue('lo');
        c.close();
      },
    })),
    measureContextUsage: vi.fn(async (t: string) => Math.ceil(t.length / 4)),
    contextWindow: window,
    contextUsage: 0,
    destroy: vi.fn(),
  };
}

const chat: ChatRequest = {
  kind: 'chat', provider: 'chrome', model: 'gemini-nano', system: 'SYS', temperature: 0.3,
  messages: [{ role: 'user', content: 'earlier q' }, { role: 'assistant', content: 'earlier a' }, { role: 'user', content: 'now?' }],
};

describe('splitChat', () => {
  it('puts system + history in initial prompts and prompts with the last user turn', () => {
    const { initial, last } = splitChat(chat);
    expect(initial.map((m) => m.role)).toEqual(['system', 'user', 'assistant']);
    expect(last).toBe('now?');
  });
});

describe('shrink / fitPrompt', () => {
  const grounded = `<<<CHAPTER_CONTEXT>>>\n${'chunk text '.repeat(400)}\n<<<END_CHAPTER_CONTEXT>>>\n\nStudent's question: why?`;
  it('keeps the question and the start of the chapter block', () => {
    const out = shrink(grounded, 0.3);
    expect(out.length).toBeLessThan(grounded.length * 0.4);
    expect(out.startsWith('<<<CHAPTER_CONTEXT>>>')).toBe(true);
    expect(out.endsWith("Student's question: why?")).toBe(true);
  });
  it('cuts the middle when there is no chapter block', () => {
    const out = shrink(`HEAD${'x'.repeat(1000)}TAIL`, 0.2);
    expect(out.startsWith('HEAD')).toBe(true);
    expect(out.endsWith('TAIL')).toBe(true);
  });
  it('fits a long prompt into the context window', async () => {
    const s = fakeSession('x', 1300); // 1300 − 1024 reserve = 276 tokens free
    const out = await fitPrompt(s as unknown as LanguageModelSession, grounded);
    expect(Math.ceil(out.length / 4)).toBeLessThanOrEqual(276);
    expect(out.endsWith("Student's question: why?")).toBe(true);
  });
});

describe('runChromeAi', () => {
  it('reports unsupported Chrome', async () => {
    expect(await chromeAiStatus()).toBe('unsupported');
    expect((await runChromeAi(chat)).ok).toBe(false);
  });

  it('answers a chat with clamped sampling and destroys the session', async () => {
    const s = fakeSession('  Evaporation!  ');
    const create = vi.fn(async (_opts: LanguageModelCreateOptions) => s);
    setLM({ availability: async () => 'available', create, params: async () => ({ defaultTopK: 3, maxTopK: 8, defaultTemperature: 1, maxTemperature: 2 }) });
    const res = await runChromeAi(chat);
    expect(res).toMatchObject({ ok: true, text: 'Evaporation!' });
    expect(create.mock.calls[0]![0]).toMatchObject({ temperature: 0.3, topK: 3 });
    expect(s.destroy).toHaveBeenCalled();
  });

  it('streams deltas', async () => {
    setLM({ availability: async () => 'available', create: async () => fakeSession('') });
    const deltas: string[] = [];
    const res = await runChromeAi(chat, (d) => deltas.push(d));
    expect(deltas).toEqual(['Hel', 'lo']);
    expect(res).toMatchObject({ ok: true, text: 'Hello' });
  });

  it('refuses web search and validates via availability', async () => {
    setLM({ availability: async () => 'downloadable', create: async () => fakeSession('') });
    expect((await runChromeAi({ kind: 'webSearch', provider: 'chrome', model: 'm', system: '', question: 'q' })).ok).toBe(false);
    const v = await runChromeAi({ kind: 'validateKey', provider: 'chrome', model: 'm' });
    expect(v.ok ? '' : v.error.code).toBe('no_key');
  });

  it('maps a context-overflow error', async () => {
    setLM({ availability: async () => 'available', create: async () => { throw new DOMException('too big', 'QuotaExceededError'); } });
    const res = await runChromeAi(chat);
    expect(res.ok ? '' : res.error.code).toBe('blocked');
  });
});

describe('helpers', () => {
  it('estimates usage at ~4 chars per token', () => {
    expect(estimateUsage('abcdefgh', 'abcd')).toEqual({ inputTokens: 2, outputTokens: 1 });
  });
  it('maps unknown errors to a retryable server error', () => {
    expect(mapChromeAiError(new Error('boom')).code).toBe('server');
  });
});
