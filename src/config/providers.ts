// Provider catalog (PRD §6.6). Each provider exposes text + vision models.
// Host permissions in manifest.json must stay in sync with `apiBase` hosts.
export const PROVIDER_IDS = ['openai', 'anthropic', 'gemini', 'openrouter', 'chrome'] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export interface ModelOption {
  readonly id: string;
  readonly label: string;
  // Approximate USD per 1M tokens, used for the pre-ingest cost estimate
  // (PRD §6.10). These are coarse and must be treated as ±50% (TRD §11).
  readonly inputPerMTokUsd: number;
  readonly outputPerMTokUsd: number;
  readonly estimated?: boolean; // price guessed from the model family (see findModel)
}

export interface ProviderSpec {
  readonly id: ProviderId;
  readonly label: string;
  readonly apiBase: string;
  readonly textModels: readonly ModelOption[];
  readonly visionModels: readonly ModelOption[];
  // A small/fast model for the second-pass safety check (TRD D6).
  readonly safetyModelId: string;
  readonly getKeyUrl: string;
  // Disclosures for the minors-consent gate (PRD §7.1a, TRD O2).
  readonly tosUrl: string;
  readonly privacyUrl: string;
  // false = no API key: Chrome's built-in on-device model (src/lib/llm/chrome-ai.ts).
  readonly needsKey: boolean;
  // Prices for models a key may list (src/lib/llm/models) that aren't in the
  // default dropdown. Approximate list prices (±50%, TRD §11).
  readonly pricedModels?: readonly ModelOption[];
}

export const PROVIDERS: Readonly<Record<ProviderId, ProviderSpec>> = {
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic Claude',
    apiBase: 'https://api.anthropic.com',
    textModels: [
      { id: 'claude-opus-4-8', label: 'Claude Opus 4.8', inputPerMTokUsd: 15, outputPerMTokUsd: 75 },
      { id: 'claude-sonnet-5', label: 'Claude Sonnet 5', inputPerMTokUsd: 3, outputPerMTokUsd: 15 },
      { id: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5', inputPerMTokUsd: 0.8, outputPerMTokUsd: 4 },
    ],
    visionModels: [
      { id: 'claude-opus-4-8', label: 'Claude Opus 4.8', inputPerMTokUsd: 15, outputPerMTokUsd: 75 },
      { id: 'claude-sonnet-5', label: 'Claude Sonnet 5', inputPerMTokUsd: 3, outputPerMTokUsd: 15 },
    ],
    safetyModelId: 'claude-haiku-4-5-20251001',
    getKeyUrl: 'https://console.anthropic.com/settings/keys',
    tosUrl: 'https://www.anthropic.com/legal/consumer-terms',
    privacyUrl: 'https://www.anthropic.com/legal/privacy',
    needsKey: true,
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    apiBase: 'https://api.openai.com',
    textModels: [
      { id: 'gpt-4.1', label: 'GPT-4.1', inputPerMTokUsd: 2, outputPerMTokUsd: 8 },
      { id: 'gpt-4o', label: 'GPT-4o', inputPerMTokUsd: 2.5, outputPerMTokUsd: 10 },
      { id: 'gpt-4o-mini', label: 'GPT-4o mini', inputPerMTokUsd: 0.15, outputPerMTokUsd: 0.6 },
    ],
    visionModels: [
      { id: 'gpt-4.1', label: 'GPT-4.1', inputPerMTokUsd: 2, outputPerMTokUsd: 8 },
      { id: 'gpt-4o', label: 'GPT-4o', inputPerMTokUsd: 2.5, outputPerMTokUsd: 10 },
    ],
    safetyModelId: 'gpt-4o-mini',
    pricedModels: [
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini', inputPerMTokUsd: 0.4, outputPerMTokUsd: 1.6 },
      { id: 'gpt-4.1-nano', label: 'GPT-4.1 nano', inputPerMTokUsd: 0.1, outputPerMTokUsd: 0.4 },
      { id: 'o1', label: 'o1', inputPerMTokUsd: 15, outputPerMTokUsd: 60 },
      { id: 'o3', label: 'o3', inputPerMTokUsd: 2, outputPerMTokUsd: 8 },
      { id: 'o4-mini', label: 'o4-mini', inputPerMTokUsd: 1.1, outputPerMTokUsd: 4.4 },
      { id: 'gpt-5', label: 'GPT-5', inputPerMTokUsd: 1.25, outputPerMTokUsd: 10 },
      { id: 'gpt-5-mini', label: 'GPT-5 mini', inputPerMTokUsd: 0.25, outputPerMTokUsd: 2 },
      { id: 'gpt-5-nano', label: 'GPT-5 nano', inputPerMTokUsd: 0.05, outputPerMTokUsd: 0.4 },
    ],
    getKeyUrl: 'https://platform.openai.com/api-keys',
    tosUrl: 'https://openai.com/policies/terms-of-use',
    privacyUrl: 'https://openai.com/policies/privacy-policy',
    needsKey: true,
  },
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    apiBase: 'https://generativelanguage.googleapis.com',
    textModels: [
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', inputPerMTokUsd: 1.25, outputPerMTokUsd: 10 },
      { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', inputPerMTokUsd: 0.1, outputPerMTokUsd: 0.4 },
      { id: 'gemini-1.5-pro', label: 'Gemini 1.5 Pro', inputPerMTokUsd: 1.25, outputPerMTokUsd: 5 },
    ],
    visionModels: [
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', inputPerMTokUsd: 1.25, outputPerMTokUsd: 10 },
      { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', inputPerMTokUsd: 0.1, outputPerMTokUsd: 0.4 },
    ],
    safetyModelId: 'gemini-2.0-flash',
    getKeyUrl: 'https://aistudio.google.com/app/apikey',
    tosUrl: 'https://ai.google.dev/gemini-api/terms',
    privacyUrl: 'https://policies.google.com/privacy',
    needsKey: true,
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    apiBase: 'https://openrouter.ai/api',
    textModels: [
      { id: 'anthropic/claude-3.5-sonnet', label: 'Claude 3.5 Sonnet (OpenRouter)', inputPerMTokUsd: 3.0, outputPerMTokUsd: 15.0 },
      { id: 'openai/gpt-4o-mini', label: 'GPT-4o mini (OpenRouter)', inputPerMTokUsd: 0.15, outputPerMTokUsd: 0.60 },
      { id: 'openai/gpt-4o', label: 'GPT-4o (OpenRouter)', inputPerMTokUsd: 2.50, outputPerMTokUsd: 10.00 },
      { id: 'google/gemini-2.0-flash', label: 'Gemini 2.0 Flash (OpenRouter)', inputPerMTokUsd: 0.10, outputPerMTokUsd: 0.40 },
    ],
    visionModels: [
      { id: 'anthropic/claude-3.5-sonnet', label: 'Claude 3.5 Sonnet (OpenRouter)', inputPerMTokUsd: 3.0, outputPerMTokUsd: 15.0 },
      { id: 'openai/gpt-4o-mini', label: 'GPT-4o mini (OpenRouter)', inputPerMTokUsd: 0.15, outputPerMTokUsd: 0.60 },
      { id: 'openai/gpt-4o', label: 'GPT-4o (OpenRouter)', inputPerMTokUsd: 2.50, outputPerMTokUsd: 10.00 },
      { id: 'google/gemini-2.0-flash', label: 'Gemini 2.0 Flash (OpenRouter)', inputPerMTokUsd: 0.10, outputPerMTokUsd: 0.40 },
    ],
    safetyModelId: 'openai/gpt-4o-mini',
    getKeyUrl: 'https://openrouter.ai/keys',
    tosUrl: 'https://openrouter.ai/terms',
    privacyUrl: 'https://openrouter.ai/privacy',
    needsKey: true,
  },
  chrome: {
    id: 'chrome',
    label: "Chrome's built-in AI (Gemini Nano, on this device)",
    apiBase: '', // on-device: no network calls, no host permission
    textModels: [{ id: 'gemini-nano', label: 'Gemini Nano (on-device)', inputPerMTokUsd: 0, outputPerMTokUsd: 0 }],
    visionModels: [{ id: 'gemini-nano', label: 'Gemini Nano (on-device)', inputPerMTokUsd: 0, outputPerMTokUsd: 0 }],
    safetyModelId: 'gemini-nano',
    getKeyUrl: 'https://developer.chrome.com/docs/ai/get-started',
    tosUrl: 'https://policies.google.com/terms/generative-ai/use-policy',
    privacyUrl: 'https://policies.google.com/privacy',
    needsKey: false,
  },
};

export const needsApiKey = (provider: ProviderId): boolean => PROVIDERS[provider].needsKey;

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
  { code: 'bn', label: 'বাংলা (Bengali)' },
  { code: 'te', label: 'తెలుగు (Telugu)' },
  { code: 'mr', label: 'मराठी (Marathi)' },
  { code: 'ta', label: 'தமிழ் (Tamil)' },
] as const;

export const AGE_BANDS = [6, 8, 10, 12, 14, 16, 18] as const;

// Models the stored key can actually use (src/lib/llm/models), registered
// from the cached "list models" response. Empty = use the built-in catalog.
export interface LiveModel {
  readonly id: string;
  readonly label: string;
  readonly inputPerMTokUsd?: number;
  readonly outputPerMTokUsd?: number;
}
const live = new Map<ProviderId, readonly LiveModel[]>();

export function registerLiveModels(provider: ProviderId, models: readonly LiveModel[]): void {
  if (models.length > 0) live.set(provider, models);
  else live.delete(provider);
}

const catalog = (provider: ProviderId): ModelOption[] => {
  const spec = PROVIDERS[provider];
  return [...spec.textModels, ...spec.visionModels, ...(spec.pricedModels ?? [])];
};

// Model tiers price alike across versions ("claude-sonnet-4-5" ≈ Sonnet 5).
// Order matters: the more specific name first.
const TIERS = ['opus', 'sonnet', 'haiku', 'nano', 'mini', 'flash-lite', 'flash', 'pro'] as const;
const total = (m: ModelOption): number => m.inputPerMTokUsd + m.outputPerMTokUsd;

function sameTier(known: readonly ModelOption[], modelId: string): ModelOption | undefined {
  const tier = TIERS.find((t) => modelId.includes(t));
  if (!tier) return undefined;
  const hasTier = (id: string): boolean => TIERS.find((t) => id.includes(t)) === tier;
  return known.filter((m) => hasTier(m.id)).sort((a, b) => total(b) - total(a))[0];
}

// Price for any model id, so the budget never silently skips a call:
// exact catalog entry → real price from the live list (OpenRouter) → the
// catalog model whose id is the longest prefix (e.g. "gpt-4o-2024-08-06" →
// gpt-4o) → otherwise the provider's MOST expensive model, flagged estimated,
// so an unknown model is over- rather than under-counted.
export function findModel(provider: ProviderId, modelId: string): ModelOption | undefined {
  const known = catalog(provider);
  if (known.length === 0) return undefined;
  const exact = known.find((m) => m.id === modelId);
  if (exact) return exact;
  const l = live.get(provider)?.find((m) => m.id === modelId);
  if (l && l.inputPerMTokUsd !== undefined && l.outputPerMTokUsd !== undefined) {
    return { id: l.id, label: l.label, inputPerMTokUsd: l.inputPerMTokUsd, outputPerMTokUsd: l.outputPerMTokUsd };
  }
  const family =
    known.filter((m) => modelId.startsWith(m.id)).sort((a, b) => b.id.length - a.id.length)[0] ?? sameTier(known, modelId);
  if (family) return { ...family, id: modelId, label: l?.label ?? modelId, estimated: true };
  const priciest = [...known].sort((a, b) => total(b) - total(a))[0]!;
  return { ...priciest, id: modelId, label: l?.label ?? modelId, estimated: true };
}

// Non-technical users pick ONE "AI model" that both answers questions and reads
// photos. The vision-capable models are also strong text models, so we surface
// that set as the single unified choice (used for both text and vision).
// The live list (what this key can use) when known, else the built-in one.
export function unifiedModels(provider: ProviderId): readonly ModelOption[] {
  const l = live.get(provider);
  return l ? l.map((m) => findModel(provider, m.id)!) : PROVIDERS[provider].visionModels;
}

// Prefer the built-in default when the key can use it (a known-good choice).
export function defaultUnifiedModelId(provider: ProviderId): string {
  const list = unifiedModels(provider);
  const preferred = PROVIDERS[provider].visionModels.find((m) => list.some((x) => x.id === m.id));
  return (preferred ?? list[0] ?? PROVIDERS[provider].visionModels[0]!).id;
}

// Model for the second-pass safety review: the provider's small default if
// this key can use it; otherwise a small model the key does list; otherwise the
// model the parent chose. (A key restricted to a few models must never leave a
// young child with every answer withheld because the review model is refused.)
const SMALL = /haiku|nano|mini|flash/;
export function safetyModelFor(provider: ProviderId, textModel: string): string {
  const preferred = PROVIDERS[provider].safetyModelId;
  const l = live.get(provider);
  if (!l || l.some((m) => m.id === preferred)) return preferred;
  return l.find((m) => SMALL.test(m.id))?.id ?? textModel;
}

// Coerce a possibly text-only saved model to a valid unified (dual-capable) one.
// With a live list, anything outside it goes. Without one (cache expired or not
// loaded yet), only replace ids known to be unusable — a model picked from an
// earlier live list must not be silently swapped out.
export function coerceUnifiedModelId(provider: ProviderId, modelId: string): string {
  const spec = PROVIDERS[provider];
  if (live.has(provider)) return unifiedModels(provider).some((m) => m.id === modelId) ? modelId : defaultUnifiedModelId(provider);
  const textOnly = spec.textModels.some((m) => m.id === modelId) && !spec.visionModels.some((m) => m.id === modelId);
  return !modelId || textOnly ? defaultUnifiedModelId(provider) : modelId;
}
