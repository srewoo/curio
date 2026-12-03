import { PROVIDERS, type ProviderId } from '@/config/providers';
import { AdapterError, statusToCode } from '@/lib/llm/provider';
import { PARSERS, type RemoteModel } from './parse';

// "Which models can this key use?" — runs in the service worker, which holds
// the key. One GET per provider (Anthropic pages through, capped).

type CloudProvider = Exclude<ProviderId, 'chrome'>;
const MAX_PAGES = 5;

async function getJson(url: string, headers: HeadersInit, label: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { headers });
  } catch {
    throw new AdapterError('network', `Could not reach ${label}.`);
  }
  if (!res.ok) throw new AdapterError(statusToCode(res.status), `${label} error ${res.status}.`);
  return res.json();
}

async function anthropicPages(apiKey: string): Promise<unknown> {
  const headers = {
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
  };
  const all: unknown[] = [];
  let after: string | undefined;
  for (let i = 0; i < MAX_PAGES; i++) {
    const q = new URLSearchParams({ limit: '100', ...(after ? { after_id: after } : {}) });
    const page = (await getJson(`${PROVIDERS.anthropic.apiBase}/v1/models?${q}`, headers, 'Anthropic')) as {
      data?: unknown[];
      has_more?: boolean;
      last_id?: string;
    };
    all.push(...(page.data ?? []));
    if (!page.has_more || !page.last_id) break;
    after = page.last_id;
  }
  return { data: all };
}

// /models is public, so /key is what proves the key works. Only an explicit
// rejection counts; if that endpoint moves (404 etc.), still list models.
async function openRouterList(apiKey: string): Promise<unknown> {
  const auth = { authorization: `Bearer ${apiKey}` };
  try {
    await getJson(`${PROVIDERS.openrouter.apiBase}/v1/key`, auth, 'OpenRouter');
  } catch (err) {
    if (err instanceof AdapterError && err.code === 'invalid_key') throw err;
  }
  return getJson(`${PROVIDERS.openrouter.apiBase}/v1/models`, auth, 'OpenRouter');
}

function rawList(provider: CloudProvider, apiKey: string): Promise<unknown> {
  switch (provider) {
    case 'openai':
      return getJson(`${PROVIDERS.openai.apiBase}/v1/models`, { authorization: `Bearer ${apiKey}` }, 'OpenAI');
    case 'anthropic':
      return anthropicPages(apiKey);
    case 'gemini':
      return getJson(`${PROVIDERS.gemini.apiBase}/v1beta/models?pageSize=1000&key=${encodeURIComponent(apiKey)}`, {}, 'Gemini');
    case 'openrouter':
      return openRouterList(apiKey);
  }
}

export async function listModels(provider: ProviderId, apiKey: string): Promise<RemoteModel[]> {
  if (provider === 'chrome') return [];
  return PARSERS[provider](await rawList(provider, apiKey));
}
