import { z } from 'zod';
import type { ProviderId } from '@/config/providers';
import { callBroker } from '@/lib/llm/client';
import { extractJson } from '@/lib/util/json';

// Short-answer checking (fill-in-the-blank, typed flashcard answers). A cheap
// local match runs first — case, punctuation, articles, plurals, small typos,
// and number forms (½ = 0.5 = 1/2) — so most answers never cost an LLM call.
// Only when that fails do we ask the model whether the meaning matches.

const ARTICLES = /\b(the|a|an)\b/g;
const VULGAR: Readonly<Record<string, string>> = { '½': '1/2', '⅓': '1/3', '¼': '1/4', '¾': '3/4', '⅔': '2/3' };

export function normalizeAnswer(text: string): string {
  return text
    .toLowerCase()
    .replace(/[½⅓¼¾⅔]/g, (c) => ` ${VULGAR[c] ?? c} `)
    .replace(/[“”"'’`]/g, '')
    .replace(/[^\p{L}\p{N}/.\-\s]/gu, ' ')
    .replace(ARTICLES, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.$/, '');
}

// "1/2", "0.5", "2 1/2", "50%" → number; null when not purely numeric.
export function parseNumber(text: string): number | null {
  const t = text.replace(/,/g, '').trim();
  let m = /^(-?\d+)\s+(\d+)\/(\d+)$/.exec(t);
  if (m) return Number(m[1]) + Math.sign(Number(m[1]) || 1) * (Number(m[2]) / Number(m[3]));
  m = /^(-?\d+)\/(\d+)$/.exec(t);
  if (m) return Number(m[2]) === 0 ? null : Number(m[1]) / Number(m[2]);
  m = /^(-?\d*\.?\d+)%$/.exec(t);
  if (m) return Number(m[1]) / 100;
  return /^-?\d*\.?\d+$/.test(t) ? Number(t) : null;
}

export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length]!;
}

const singular = (w: string): string => w.replace(/(?<=\w{3})(es|s)$/, '');

// Typo budget grows with word length; short words must be exact so "cat" ≠ "car".
const typoBudget = (len: number): number => (len >= 9 ? 2 : len >= 5 ? 1 : 0);

export function localMatch(student: string, expected: string): boolean {
  const s = normalizeAnswer(student);
  const e = normalizeAnswer(expected);
  if (!s || !e) return false;
  if (s === e) return true;
  const ns = parseNumber(s);
  const ne = parseNumber(e);
  if (ns !== null && ne !== null) return Math.abs(ns - ne) < 1e-9;
  if (ns !== null || ne !== null) return false;
  const ss = s.split(' ').map(singular).join(' ');
  const se = e.split(' ').map(singular).join(' ');
  if (ss === se) return true;
  return editDistance(ss, se) <= typoBudget(se.length);
}

const verdictSchema = z.object({ correct: z.boolean() });

// Meaning check for answers the local matcher rejects ("H2O" vs "water").
// Returns null when the model can't be reached so the caller can decide.
export async function semanticMatch(
  provider: ProviderId,
  model: string,
  question: string,
  expected: string,
  student: string,
): Promise<boolean | null> {
  const res = await callBroker({
    kind: 'chat',
    provider,
    model,
    system:
      "You check a child's short answer. Decide if it means the same as the expected answer for this question " +
      '(synonyms, equivalent forms and minor spelling slips are fine; a different or vaguer answer is not). ' +
      'Return ONLY JSON: {"correct": true|false}.',
    messages: [{ role: 'user', content: `Question: ${question}\nExpected: ${expected}\nStudent: ${student}` }],
    maxTokens: 20,
    temperature: 0,
  });
  if (!res.ok) return null;
  const parsed = verdictSchema.safeParse(extractJson(res.text));
  return parsed.success ? parsed.data.correct : null;
}

export async function checkShortAnswer(
  provider: ProviderId,
  model: string,
  question: string,
  expected: string,
  student: string,
): Promise<boolean | null> {
  if (!student.trim()) return false;
  if (localMatch(student, expected)) return true;
  // null = couldn't check: the caller shows the answer without scoring it, so
  // an outage neither penalises the child nor inflates their mastery.
  return semanticMatch(provider, model, question, expected, student);
}
