import { PROVIDERS, type ProviderId } from '@/config/providers';
import { SAFETY } from '@/config/constants';
import { SAFETY_REVIEW_SYSTEM } from './system-prompt';
import { callBroker } from '@/lib/llm/client';

// Second-pass safety review (PRD §6.7, TRD D6). Runs only at/below the age gate,
// against a small/fast model.
//
// Fails CLOSED: a young child sees a draft only on an explicit "SAFE" verdict.
// An infra error (after the service worker's own retry/backoff) or an
// unparseable verdict yields 'unavailable', and the caller shows a "try again"
// message instead of the unreviewed draft.

export type ReviewVerdict = 'safe' | 'unsafe' | 'unavailable';

export const REVIEW_UNAVAILABLE_REPLY =
  "I couldn't double-check my answer just now. Please ask me again in a moment.";

export function needsSecondPass(age: number): boolean {
  return age <= SAFETY.secondPassAgeGate;
}

// Strict parse: "UNSAFE" anywhere wins; otherwise the reply must be "SAFE".
export function parseVerdict(text: string): ReviewVerdict {
  const t = text.trim().toUpperCase();
  if (/\bUNSAFE\b/.test(t)) return 'unsafe';
  if (/^\W*SAFE\W*$/.test(t)) return 'safe';
  return 'unavailable';
}

export async function reviewDraft(provider: ProviderId, draft: string): Promise<ReviewVerdict> {
  const res = await callBroker({
    kind: 'chat',
    provider,
    model: PROVIDERS[provider].safetyModelId,
    system: SAFETY_REVIEW_SYSTEM,
    messages: [{ role: 'user', content: draft }],
    maxTokens: 4,
    temperature: 0,
  });
  if (!res.ok) {
    console.warn('[Curio] Safety review unavailable; withholding draft.', res.error.code);
    return 'unavailable';
  }
  return parseVerdict(res.text);
}
