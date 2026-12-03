import { registerLiveModels, type ProviderId } from '@/config/providers';
import { callBroker } from '@/lib/llm/client';
import type { BrokerError } from '@/types/messages';
import type { RemoteModel } from './parse';
import { MODELS_CACHE_KEY } from './keys';

// Page-side cache of each provider's live model list (24 h). Cleared whenever
// the API key is set or cleared (settings-store), so a new key re-lists.

export const MODELS_TTL_MS = 24 * 3_600_000;

interface Entry {
  readonly fetchedAt: number;
  readonly models: readonly RemoteModel[];
}
type CacheMap = Partial<Record<ProviderId, Entry>>;

export type ModelsResult =
  | { readonly ok: true; readonly models: readonly RemoteModel[]; readonly source: 'live' | 'builtin' }
  | { readonly ok: false; readonly error: BrokerError };

const hasStorage = (): boolean => typeof chrome !== 'undefined' && !!chrome.storage?.local;

async function readCache(): Promise<CacheMap> {
  if (!hasStorage()) return {};
  const bag = await chrome.storage.local.get(MODELS_CACHE_KEY);
  const v = bag[MODELS_CACHE_KEY] as unknown;
  return v && typeof v === 'object' ? (v as CacheMap) : {};
}

async function writeEntry(provider: ProviderId, entry: Entry): Promise<void> {
  if (!hasStorage()) return;
  await chrome.storage.local.set({ [MODELS_CACHE_KEY]: { ...(await readCache()), [provider]: entry } });
}

export const isFresh = (e: Entry | undefined, now: number): e is Entry => !!e && now - e.fetchedAt < MODELS_TTL_MS && e.models.length > 0;

// Register every cached list at startup so prices and the dropdown are right
// before Settings is opened.
export async function warmModelCache(): Promise<void> {
  for (const [p, e] of Object.entries(await readCache()) as [ProviderId, Entry][]) registerLiveModels(p, e.models);
}

export async function loadModels(provider: ProviderId, opts: { force?: boolean; now?: number } = {}): Promise<ModelsResult> {
  if (provider === 'chrome') return { ok: true, models: [], source: 'builtin' };
  const now = opts.now ?? Date.now();
  const cached = (await readCache())[provider];
  if (!opts.force && isFresh(cached, now)) {
    registerLiveModels(provider, cached.models);
    return { ok: true, models: cached.models, source: 'live' };
  }
  const res = await callBroker({ kind: 'listModels', provider, model: '' });
  if (!res.ok) return { ok: false, error: res.error };
  const models = res.models ?? [];
  // An empty list (nothing Curio can use) keeps the built-in catalog.
  registerLiveModels(provider, models);
  if (models.length > 0) await writeEntry(provider, { fetchedAt: now, models });
  return { ok: true, models, source: models.length > 0 ? 'live' : 'builtin' };
}
