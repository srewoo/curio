import { afterEach, describe, expect, it, vi } from 'vitest';
import { listModels } from './fetch';

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status });
afterEach(() => vi.unstubAllGlobals());

describe('listModels', () => {
  it('pages through Anthropic', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ data: [{ id: 'claude-a' }], has_more: true, last_id: 'claude-a' }))
      .mockResolvedValueOnce(json({ data: [{ id: 'claude-b' }], has_more: false }));
    vi.stubGlobal('fetch', fetchMock);
    expect((await listModels('anthropic', 'k')).map((m) => m.id)).toEqual(['claude-a', 'claude-b']);
    expect(String(fetchMock.mock.calls[1]![0])).toContain('after_id=claude-a');
  });

  it('maps a rejected key to invalid_key', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({}, 401)));
    await expect(listModels('openai', 'bad')).rejects.toMatchObject({ code: 'invalid_key' });
  });

  it('OpenRouter: a rejected key fails, a missing /key endpoint does not', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json({}, 401)));
    await expect(listModels('openrouter', 'bad')).rejects.toMatchObject({ code: 'invalid_key' });
    const models = { data: [{ id: 'a/b', name: 'AB', architecture: { input_modalities: ['image'] } }] };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json({}, 404)).mockResolvedValueOnce(json(models)));
    expect((await listModels('openrouter', 'k')).map((m) => m.id)).toEqual(['a/b']);
  });

  it('never calls out for the on-device provider', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    expect(await listModels('chrome', '')).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });
});
