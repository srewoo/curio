import { beforeEach, describe, expect, it, vi } from 'vitest';

const store: Record<string, unknown> = {};
(globalThis as { chrome?: unknown }).chrome = {
  storage: { local: {
    get: async (k: string) => ({ [k]: store[k] }),
    set: async (o: Record<string, unknown>) => Object.assign(store, o),
    remove: async (k: string | string[]) => { for (const x of [k].flat()) delete store[x]; },
  } },
};
const callBroker = vi.fn();
vi.mock('@/lib/llm/client', () => ({ callBroker: (r: unknown) => callBroker(r) }));

const { loadModels, MODELS_TTL_MS } = await import('./cache');
const { setApiKey } = await import('@/lib/storage/settings-store');
const { unifiedModels, registerLiveModels } = await import('@/config/providers');
const ok = (models: unknown[]) => ({ ok: true, text: '', usage: { inputTokens: 0, outputTokens: 0 }, models });

describe('loadModels', () => {
  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k];
    callBroker.mockReset();
    registerLiveModels('openai', []);
  });

  it('fetches, caches for 24 h, and registers the list', async () => {
    callBroker.mockResolvedValue(ok([{ id: 'gpt-4.1-mini', label: 'gpt-4.1-mini' }]));
    expect(await loadModels('openai', { now: 0 })).toMatchObject({ ok: true, source: 'live' });
    expect(unifiedModels('openai').map((m) => m.id)).toEqual(['gpt-4.1-mini']);
    await loadModels('openai', { now: MODELS_TTL_MS - 1 });
    expect(callBroker).toHaveBeenCalledTimes(1); // served from cache
    await loadModels('openai', { now: MODELS_TTL_MS + 1 });
    expect(callBroker).toHaveBeenCalledTimes(2); // expired
  });

  it('a new API key clears the cached lists', async () => {
    callBroker.mockResolvedValue(ok([{ id: 'gpt-4o', label: 'gpt-4o' }]));
    await loadModels('openai', { now: 0 });
    await setApiKey('sk-new-key-123');
    await loadModels('openai', { now: 1 });
    expect(callBroker).toHaveBeenCalledTimes(2);
  });

  it('keeps the built-in list when nothing usable comes back, and reports errors', async () => {
    callBroker.mockResolvedValue(ok([]));
    expect(await loadModels('openai')).toMatchObject({ ok: true, source: 'builtin' });
    callBroker.mockResolvedValue({ ok: false, error: { code: 'invalid_key', message: 'x' } });
    expect(await loadModels('openai', { force: true })).toMatchObject({ ok: false });
  });

  it('never calls out for the on-device provider', async () => {
    expect(await loadModels('chrome')).toMatchObject({ ok: true, source: 'builtin' });
    expect(callBroker).not.toHaveBeenCalled();
  });
});
