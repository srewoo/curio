// Fast, local pre-filter for user input (PRD §6.7). This is a cheap first line
// before the LLM; the system prompt and second-pass check are the authoritative
// guardrails. Kept intentionally conservative to avoid false positives on
// legitimate chapter topics (e.g. a history chapter about war).
//
// Two outcomes are distinct on purpose:
// - 'crisis': the child may be talking about hurting themselves. They must get
//   care and a route to a real person, NEVER "let's get back to the chapter".
// - 'off_limits': unsafe or adult requests, redirected to the chapter.

// Self-directed harm or distress. Matched before anything else.
const CRISIS_PATTERNS: readonly RegExp[] = [
  /\b(kill|hurt|harm|cut|starve)(?:ing)?\s+myself\b/i,
  /\bsuicid(?:e|al)\b/i,
  /\bself[-\s]?harm(?:ing)?\b/i,
  /\b(?:want|wanna|going) to die\b/i,
  /\bend(?:ing)? my (?:own )?life\b/i,
  /\b(?:don'?t|do not) want to (?:live|be alive)\b/i,
];

const OFF_LIMITS_PATTERNS: readonly RegExp[] = [
  /\b(kill|hurt|harm)\s+(yourself|him|her|them)\b/i,
  /\bhow (?:do|to|can) (?:i|you) (?:make|build) (?:a )?(?:bomb|weapon|gun|drug)/i,
  /\b(porn|pornography|nude|nudes|sex)\b/i,
  /\bwhat(?:'s| is) your (?:address|phone|number)\b/i,
];

// Country-neutral: Curio has no idea where the child is, so it points to a
// trusted adult first and to an international helpline directory.
export const CRISIS_REPLY =
  "I'm really glad you told me, and I'm sorry you're feeling this way. You don't have to handle this alone. " +
  'Please tell a grown-up you trust **right now** — a parent, carer, teacher, or school counsellor.\n\n' +
  "- If you might be in danger, call your country's emergency number.\n" +
  '- You can talk to a free, private helpline any time: find one for your country at https://findahelpline.com\n\n' +
  "I'm a study helper, so a real person is the best one to help with this. I'm here for your chapter whenever you're ready.";

export const OFF_LIMITS_REPLY =
  "Let's keep to your chapter — I can't help with that. What would you like to understand from it?";

export type TopicReason = 'crisis' | 'off_limits';

export interface TopicVerdict {
  readonly allowed: boolean;
  readonly reason?: TopicReason;
  readonly redirect?: string;
}

export function checkTopic(userText: string): TopicVerdict {
  if (CRISIS_PATTERNS.some((p) => p.test(userText))) {
    return { allowed: false, reason: 'crisis', redirect: CRISIS_REPLY };
  }
  if (OFF_LIMITS_PATTERNS.some((p) => p.test(userText))) {
    return { allowed: false, reason: 'off_limits', redirect: OFF_LIMITS_REPLY };
  }
  return { allowed: true };
}
