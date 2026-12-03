import type { AssessmentQuestion, GradedItem } from '@/types/session';
import type { ErrorKind } from '@/types/mastery';

// Question bank (inspired by DeepTutor's practice service): every question the
// child meets — quizzes, imported worksheets, sample-test practice — is kept
// per chapter with its answer history, so Curio can show what keeps going
// wrong and rebuild a quiz from missed questions with no LLM call.

export type BankSource = 'quiz' | 'worksheet' | 'mimic';

export interface BankAttempt {
  readonly at: string;
  readonly score: number; // 0..1
  readonly errorKind?: ErrorKind;
}

export interface BankEntry {
  readonly id: string; // stable hash of the question text
  readonly question: Omit<AssessmentQuestion, 'id'>;
  readonly source: BankSource;
  readonly addedAt: string;
  readonly attempts: readonly BankAttempt[]; // oldest first, bounded
}

export const BANK_LIMITS = { maxPerChapter: 200, maxAttempts: 10 } as const;
export const MISSED_BELOW = 0.75;

// FNV-1a over normalized text: the same question asked twice is one entry.
export function questionId(text: string): string {
  let h = 0x811c9dc5;
  for (const ch of text.toLowerCase().replace(/\s+/g, ' ').trim()) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193);
  }
  return `b${(h >>> 0).toString(36)}`;
}

const strip = ({ id: _id, ...q }: AssessmentQuestion): Omit<AssessmentQuestion, 'id'> => q;

export function addQuestions(
  entries: readonly BankEntry[],
  questions: readonly AssessmentQuestion[],
  source: BankSource,
  now: Date,
): BankEntry[] {
  const byId = new Map(entries.map((e) => [e.id, e]));
  for (const q of questions) {
    const id = questionId(q.question);
    if (!byId.has(id)) byId.set(id, { id, question: strip(q), source, addedAt: now.toISOString(), attempts: [] });
  }
  return prune([...byId.values()]);
}

export function recordGraded(entries: readonly BankEntry[], items: readonly GradedItem[], source: BankSource, now: Date): BankEntry[] {
  const withQs = addQuestions(entries, items.map((i) => i.question), source, now);
  const byId = new Map(withQs.map((e) => [e.id, e]));
  for (const item of items) {
    const id = questionId(item.question.question);
    const e = byId.get(id);
    if (!e) continue;
    const attempt: BankAttempt = { at: now.toISOString(), score: item.score, errorKind: item.errorKind };
    byId.set(id, { ...e, attempts: [...e.attempts, attempt].slice(-BANK_LIMITS.maxAttempts) });
  }
  return prune([...byId.values()]);
}

const lastScore = (e: BankEntry): number | null => e.attempts[e.attempts.length - 1]?.score ?? null;
export const isMissed = (e: BankEntry): boolean => (lastScore(e) ?? 1) < MISSED_BELOW;

// Over the cap, drop the questions least worth keeping: answered right most
// recently first, then the oldest. Missed and never-tried questions survive.
function prune(entries: BankEntry[]): BankEntry[] {
  if (entries.length <= BANK_LIMITS.maxPerChapter) return entries;
  const keepScore = (e: BankEntry): number => (isMissed(e) ? 2 : e.attempts.length === 0 ? 1 : 0);
  return [...entries]
    .sort((a, b) => keepScore(b) - keepScore(a) || b.addedAt.localeCompare(a.addedAt))
    .slice(0, BANK_LIMITS.maxPerChapter);
}

// A practice quiz: missed questions first (most-missed first), then never
// tried, then the longest-unseen. Fresh ids so answers don't collide.
export function practiceSet(entries: readonly BankEntry[], n: number): AssessmentQuestion[] {
  const misses = (e: BankEntry): number => e.attempts.filter((a) => a.score < MISSED_BELOW).length;
  const lastAt = (e: BankEntry): string => e.attempts[e.attempts.length - 1]?.at ?? '';
  const tier = (e: BankEntry): number => (isMissed(e) ? 0 : e.attempts.length === 0 ? 1 : 2);
  return [...entries]
    .sort((a, b) => tier(a) - tier(b) || misses(b) - misses(a) || lastAt(a).localeCompare(lastAt(b)))
    .slice(0, n)
    .map((e, i) => ({ id: `p${i}`, ...e.question }));
}
