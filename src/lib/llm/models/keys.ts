// Storage key for the cached "which models can this key use" lists. Its own
// module so settings-store (also loaded by the service worker) can clear the
// cache when the key changes without importing page-only code.
export const MODELS_CACHE_KEY = 'curio.models';
