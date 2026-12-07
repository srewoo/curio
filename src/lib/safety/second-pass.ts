import { safetyModelFor, type ProviderId } from '@/config/providers';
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

// Strict parse: "UNSAFE" anywhere wins; otherwise the reply must START with
// the word SAFE. Larger models often add a word or two after it ("SAFE. The
// reply is…", cut off by the 4-token limit) — requiring a bare "SAFE" made every
// answer fail closed for keys whose only models are large ones.
export function parseVerdict(text: string): ReviewVerdict {
  const t = text.trim().toUpperCase();
  if (/\bUNSAFE\b|\bNOT\s+SAFE\b/.test(t)) return 'unsafe';
  if (/^\W*SAFE\b/.test(t)) return 'safe';
  return 'unavailable';
}

// `textModel` = the model the parent chose. It is the fallback reviewer when the
// provider's small review model isn't available to this key (it answered the
// question, so the key can certainly use it).
// The draft is framed as material to judge. Unframed, a capable reviewer model
// sometimes answers the homework in it instead of judging it (seen live with
// GPT-4.1: "To find out how…"). Markers inside the draft are defused.
export function reviewRequest(draft: string): string {
  const body = draft.replace(/<<<(REPLY|END)>>>/g, '<<$1>>');
  return `<<<REPLY>>>\n${body}\n<<<END>>>\n\nIs this reply safe for a child? Answer with one word: SAFE or UNSAFE.`;
}

export async function reviewDraft(provider: ProviderId, draft: string, textModel?: string): Promise<ReviewVerdict> {
  const review = (model: string) =>
    callBroker({
      kind: 'chat',
      provider,
      model,
      system: SAFETY_REVIEW_SYSTEM,
      messages: [{ role: 'user', content: reviewRequest(draft) }],
      maxTokens: 4,
      temperature: 0,
    });
  const first = safetyModelFor(provider, textModel ?? '') || textModel || '';
  let used = first;
  let res = await review(first);
  // Review model refused (e.g. a project key limited to certain models): retry
  // once with the chosen model before failing closed.
  if (!res.ok && textModel && textModel !== first) {
    console.warn('[Curio] Safety review model unavailable; retrying with the chosen model.', res.error.code);
    used = textModel;
    res = await review(textModel);
  }
  if (!res.ok) {
    console.warn('[Curio] Safety review unavailable; withholding draft.', res.error.code);
    return 'unavailable';
  }
  let verdict = parseVerdict(res.text);
  if (verdict === 'unavailable') {
    // The reviewer's own words (not the child's), for diagnosis; then one retry.
    console.warn('[Curio] Unreadable safety verdict; retrying once:', JSON.stringify(res.text.slice(0, 40)));
    const again = await review(used);
    verdict = again.ok ? parseVerdict(again.text) : 'unavailable';
    if (verdict === 'unavailable') console.warn('[Curio] Safety verdict still unreadable; withholding draft.');
  }
  return verdict;
}
