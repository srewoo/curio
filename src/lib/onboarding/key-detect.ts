import type { ProviderId } from '@/config/providers';

// Guess the provider from a pasted key's well-known prefix, so a parent who
// pasted a key from the wrong provider's page isn't stuck with a vague
// "rejected" error. A guess only: the key is still validated with a live call.
const PREFIXES: readonly (readonly [RegExp, ProviderId])[] = [
  [/^sk-ant-/, 'anthropic'],
  [/^sk-or-/, 'openrouter'],
  [/^AIza[0-9A-Za-z_-]{20,}$/, 'gemini'],
  [/^sk-(proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}$/, 'openai'],
];

export function detectProvider(rawKey: string): ProviderId | null {
  const key = rawKey.trim();
  for (const [re, id] of PREFIXES) if (re.test(key)) return id;
  return null;
}

// Plain-language steps a parent follows to get a key, per provider.
export const KEY_STEPS: Readonly<Partial<Record<ProviderId, readonly string[]>>> = {
  anthropic: ['Open the Anthropic Console (link below) and sign up or sign in.', 'Go to Billing and add a small amount of credit.', 'Go to API keys → "Create key", copy it, and paste it here.'],
  openai: ['Open the OpenAI platform (link below) and sign up or sign in.', 'Go to Billing and add a small amount of credit.', 'Go to API keys → "Create new secret key", copy it, and paste it here.'],
  gemini: ['Open Google AI Studio (link below) and sign in with a Google account.', 'Click "Create API key" and pick or create a project.', 'Copy the key (it starts with "AIza") and paste it here.'],
  openrouter: ['Open OpenRouter (link below) and sign up or sign in.', 'Add a small amount of credit.', 'Create a key, copy it (it starts with "sk-or-"), and paste it here.'],
};
