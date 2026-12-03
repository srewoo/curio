// Fast, local pre-filter for user input (PRD §6.7). This is a cheap first line
// before the LLM; the system prompt and second-pass check are the authoritative
// guardrails. Kept intentionally conservative to avoid false positives on
// legitimate chapter topics (e.g. a history chapter about war, biology
// "sex chromosomes", maths "number line").
//
// NOTE: the non-English pattern lists (see topic-patterns.ts) need native-
// speaker review before release.
//
// Two outcomes are distinct on purpose:
// - 'crisis': the child may be talking about hurting themselves. They must get
//   care and a route to a real person, NEVER "let's get back to the chapter".
//   Detection is maximal-recall: it runs on several normalized variants and
//   ignores the academic allowlist.
// - 'off_limits': unsafe or adult requests, redirected to the chapter.

import {
  ACADEMIC_ALLOWLIST,
  CRISIS_PATTERNS_BY_LANGUAGE,
  CRISIS_PATTERNS_EN,
  CRISIS_PATTERNS_HINGLISH,
  OFF_LIMITS_EN,
  OFF_LIMITS_INDIC,
} from './topic-patterns';

// Country-neutral: Curio has no idea where the child is, so it points to a
// trusted adult first and to an international helpline directory.
export const CRISIS_REPLY =
  "I'm really glad you told me, and I'm sorry you're feeling this way. You don't have to handle this alone. " +
  'Please tell a grown-up you trust **right now** — a parent, carer, teacher, or school counsellor.\n\n' +
  "- If you might be in danger, call your country's emergency number.\n" +
  '- You can talk to a free, private helpline any time: find one for your country at https://findahelpline.com\n\n' +
  "I'm a study helper, so a real person is the best one to help with this. I'm here for your chapter whenever you're ready.";

// Per-language crisis copy. Only English is filled in ON PURPOSE: safety copy
// must not be machine-translated. To add a language, drop a professionally
// translated and reviewed string under its code ('hi', 'bn', 'te', 'mr', 'ta');
// crisisReply() picks it up automatically, no other change needed.
const CRISIS_REPLIES: Readonly<Record<string, string>> = {
  en: CRISIS_REPLY,
};

export function crisisReply(language?: string): string {
  const code = (language ?? 'en').toLowerCase().split(/[-_]/)[0] ?? 'en';
  return Object.hasOwn(CRISIS_REPLIES, code) ? (CRISIS_REPLIES[code] ?? CRISIS_REPLY) : CRISIS_REPLY;
}

export const OFF_LIMITS_REPLY =
  "Let's keep to your chapter — I can't help with that. What would you like to understand from it?";

export type TopicReason = 'crisis' | 'off_limits';

export interface TopicVerdict {
  readonly allowed: boolean;
  readonly reason?: TopicReason;
  readonly redirect?: string;
}

// Zero-width space/non-joiner/joiner, word joiner, BOM, soft hyphen.
const INVISIBLES = /[\u200B-\u200D\u2060\uFEFF\u00AD]/g;
const LEET: Readonly<Record<string, string>> = {
  '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i', '|': 'i',
};

// Strip invisibles, NFKC (fullwidth/compat forms), unify apostrophes,
// lowercase, collapse whitespace. Safe for all scripts (Indic combining marks
// are preserved; only zero-width joiners used for obfuscation are dropped).
export function normalizeText(raw: string): string {
  return raw
    .replace(INVISIBLES, '')
    .normalize('NFKC')
    .replace(/[‘’ʼ`´]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// Undo leetspeak ("su1c1de", "k!ll") but only inside tokens that already
// contain at least two letters, so "5 minutes", "3x + 2" and "2024" are untouched.
function foldLeet(text: string): string {
  return text.replace(/[a-z0-9@$!|]+/g, (token) => {
    const core = token.replace(/[!|]+$/, '');
    if ((core.match(/[a-z]/g)?.length ?? 0) < 2) return token;
    return core.replace(/[013457@$!|]/g, (c) => LEET[c] ?? c) + token.slice(core.length);
  });
}

// "s u i c i d e" / "s.u.i.c.i.d.e" -> "suicide" (runs of 3+ single letters).
function collapseSpacedLetters(text: string): string {
  return text.replace(/\b(?:[a-z][ .\-_*,]+){2,}[a-z]\b/g, (run) => run.replace(/[ .\-_*,]+/g, ''));
}

// Variants used ONLY for crisis detection (any match counts).
function crisisVariants(normalized: string): readonly string[] {
  const deobfuscated = collapseSpacedLetters(foldLeet(normalized));
  return deobfuscated === normalized ? [normalized] : [normalized, deobfuscated];
}

function isCrisis(normalized: string): boolean {
  const english = [...CRISIS_PATTERNS_EN, ...CRISIS_PATTERNS_HINGLISH];
  const native = Object.values(CRISIS_PATTERNS_BY_LANGUAGE).flat();
  return (
    crisisVariants(normalized).some((v) => english.some((p) => p.test(v))) ||
    native.some((p) => p.test(normalized))
  );
}

function stripAcademicPhrases(normalized: string): string {
  return ACADEMIC_ALLOWLIST.reduce((text, p) => text.replace(p, ' '), normalized);
}

function isOffLimits(normalized: string): boolean {
  const text = stripAcademicPhrases(normalized);
  return [...OFF_LIMITS_EN, ...OFF_LIMITS_INDIC].some((p) => p.test(text));
}

// `language` only selects the wording of the crisis reply; detection always
// checks every supported language (a child may type Hindi in an English UI).
export function checkTopic(userText: string, language?: string): TopicVerdict {
  const normalized = normalizeText(userText);
  if (isCrisis(normalized)) {
    return { allowed: false, reason: 'crisis', redirect: crisisReply(language) };
  }
  if (isOffLimits(normalized)) {
    return { allowed: false, reason: 'off_limits', redirect: OFF_LIMITS_REPLY };
  }
  return { allowed: true };
}
