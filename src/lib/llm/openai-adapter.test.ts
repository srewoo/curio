import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChatRequest } from '@/types/messages';
import { openaiAdapter } from './openai-adapter';

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status });
const reply = (content: string) => json({ choices: [{ message: { content } }], usage: { prompt_tokens: 5, completion_tokens: 7 } });
const req = (model: string): ChatRequest => ({ kind: 'chat', provider: 'openai', model, system: 's', messages: [{ role: 'user', content: 'q' }], maxTokens: 4, temperature: 0 });
const bodyOf = (f: ReturnType<typeof vi.fn>, i = 0): Record<string, unknown> => JSON.parse(String((f.mock.calls[i]![1] as RequestInit).body));
afterEach(() => vi.unstubAllGlobals());

describe('openaiAdapter request bodies', () => {
  it('reasoning model: no temperature/max_tokens, effort + headroom', async () => {
    const f = vi.fn().mockResolvedValue(reply('SAFE'));
    vi.stubGlobal('fetch', f);
    await openaiAdapter.chat('k', req('o4-mini'));
    const b = bodyOf(f);
    expect(b).not.toHaveProperty('temperature');
    expect(b).not.toHaveProperty('max_tokens');
    expect(b).toMatchObject({ reasoning_effort: 'low', max_completion_tokens: 4 + 4096 });
  });

  it('classic model keeps temperature', async () => {
    const f = vi.fn().mockResolvedValue(reply('SAFE'));
    vi.stubGlobal('fetch', f);
    await openaiAdapter.chat('k', req('gpt-4o'));
    expect(bodyOf(f)).toMatchObject({ temperature: 0, max_completion_tokens: 4 });
    expect(bodyOf(f)).not.toHaveProperty('max_tokens');
  });

  it('vision on a reasoning model sends no temperature', async () => {
    const f = vi.fn().mockResolvedValue(reply('page text'));
    vi.stubGlobal('fetch', f);
    await openaiAdapter.vision('k', { kind: 'vision', provider: 'openai', model: 'gpt-5', system: 's', prompt: 'p', image: { mimeType: 'image/png', dataBase64: 'AA==' } });
    expect(bodyOf(f)).not.toHaveProperty('temperature');
    expect(bodyOf(f)).toMatchObject({ reasoning_effort: 'low' });
  });
});

describe('reasoning edge cases', () => {
  it('an empty answer from a reasoning model is an error, not a blank reply', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply('')));
    await expect(openaiAdapter.chat('k', req('o3'))).rejects.toMatchObject({ code: 'unknown' });
  });

  it('falls back to a normal call when streaming is refused (unverified org)', async () => {
    const f = vi.fn().mockResolvedValueOnce(json({ error: 'verify' }, 400)).mockResolvedValueOnce(reply('Full answer'));
    vi.stubGlobal('fetch', f);
    const deltas: string[] = [];
    const out = await openaiAdapter.chatStream('k', req('o3'), (d) => deltas.push(d));
    expect(out.text).toBe('Full answer');
    expect(deltas).toEqual(['Full answer']);
    expect(bodyOf(f, 1)).not.toHaveProperty('stream');
  });

  it('a classic model does not fall back (a 400 is a real error there)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({}, 400)));
    await expect(openaiAdapter.chatStream('k', req('gpt-4o'), () => undefined)).rejects.toMatchObject({ code: 'unknown' });
  });
});

describe('validateKey', () => {
  it('is a free model lookup, not a chat call', async () => {
    const f = vi.fn().mockResolvedValue(json({ id: 'o3' }));
    vi.stubGlobal('fetch', f);
    await openaiAdapter.validateKey('k', 'o3');
    expect(String(f.mock.calls[0]![0])).toMatch(/\/v1\/models\/o3$/);
    expect((f.mock.calls[0]![1] as RequestInit | undefined)?.method ?? 'GET').toBe('GET');
  });
  it('401 = bad key; 404 = key cannot use this model', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({}, 401)));
    await expect(openaiAdapter.validateKey('k', 'o3')).rejects.toMatchObject({ code: 'invalid_key' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({}, 404)));
    await expect(openaiAdapter.validateKey('k', 'o3')).rejects.toMatchObject({ code: 'unknown', message: "This key can't use o3." });
  });
});
