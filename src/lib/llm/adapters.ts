import type { ProviderId } from '@/config/providers';
import { AdapterError, type ProviderAdapter } from './provider';
import { anthropicAdapter } from './anthropic-adapter';
import { openaiAdapter } from './openai-adapter';
import { geminiAdapter } from './gemini-adapter';
import { openrouterAdapter } from './openrouter-adapter';

// Chrome's on-device model runs in the Curio page (src/lib/llm/client.ts routes
// it there). Reaching the service worker with it is a bug — fail loudly.
const wrongPlace = (): Promise<never> =>
  Promise.reject(new AdapterError('unknown', "Chrome's built-in model runs in the Curio window, not the background worker."));
const chromeGuard: ProviderAdapter = {
  chat: wrongPlace,
  chatStream: wrongPlace,
  vision: wrongPlace,
  webSearch: wrongPlace,
  validateKey: wrongPlace,
};

const ADAPTERS: Readonly<Record<ProviderId, ProviderAdapter>> = {
  anthropic: anthropicAdapter,
  openai: openaiAdapter,
  gemini: geminiAdapter,
  openrouter: openrouterAdapter,
  chrome: chromeGuard,
};

export function adapterFor(provider: ProviderId): ProviderAdapter {
  return ADAPTERS[provider];
}
