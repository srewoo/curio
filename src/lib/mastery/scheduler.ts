import type { ChapterMastery, Concept, ConceptKind, ConceptResult, ConceptState } from '@/types/mastery';

// Adaptive spaced review, FSRS-4.5 style: every concept carries a memory
// stability S (days until recall odds fall to 90%) and a difficulty D (1..10).
// Interval = S, because FSRS-4.5's forgetting curve is calibrated so that
// R(S, S) = 0.9. Answer quality (score -> rating) moves S and D, so easy
// material spaces out fast and shaky material comes back sooner.

export const PASS_SCORE = 0.6;
const DAY_MS = 86_400_000;
// A second pass within the same sitting is cramming, not a durable retrieval:
// it is recorded but does not push the next review further out or grow S.
const SAME_SESSION_MS = 6 * 3_600_000;
const MAX_ATTEMPTS = 5;
const MIN_INTERVAL_DAYS = 1;
const MAX_INTERVAL_DAYS = 180;
const MAX_STABILITY = 1000;

// FSRS-4.5 published default weights w0..w16.
const W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793,
  0.3246, 1.587, 0.2272, 2.8755] as const;
const w = (i: number): number => W[i] as number;
const FACTOR = 19 / 81; // forgetting curve R = (1 + FACTOR * t / S) ^ -0.5

// Scales the initial stability w0..w3: facts fade fastest, so they start
// shorter; ideas are understood rather than memorised (x1.0); skills, once
// practised, stick longest.
export const KIND_STABILITY_MULTIPLIER: Readonly<Record<ConceptKind, number>> = { fact: 0.6, idea: 1.0, skill: 1.2 };

// Again, Hard, Good. FSRS's "Easy" is deliberately never produced: a right
// multiple-choice answer scores 1.0 but is weak evidence of effortless recall,
// and Easy's bonus would push a child's next review out by months.
type Rating = 1 | 2 | 3;

export function ratingFor(score: number): Rating {
  if (score < PASS_SCORE) return 1;
  return score < 0.75 ? 2 : 3;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const iso = (ms: number): string => new Date(ms).toISOString();
const intervalDays = (stability: number): number =>
  clamp(Math.round(stability), MIN_INTERVAL_DAYS, MAX_INTERVAL_DAYS);

// Takes 1..4: FSRS mean-reverts difficulty toward D0(Easy) even though we never rate Easy.
const initialDifficulty = (g: number): number => clamp(w(4) - w(5) * (g - 3), 1, 10);
const initialStability = (g: Rating, kind: ConceptKind): number => w(g - 1) * KIND_STABILITY_MULTIPLIER[kind];

// Mean-reverting toward the "Easy" starting difficulty so D cannot ratchet to a bound.
function nextDifficulty(d: number, g: Rating): number {
  return clamp(w(7) * initialDifficulty(4) + (1 - w(7)) * (d - w(6) * (g - 3)), 1, 10);
}

const retrievability = (elapsedDays: number, s: number): number => (1 + (FACTOR * elapsedDays) / s) ** -0.5;

function recallStability(s: number, d: number, r: number, g: Rating): number {
  const hard = g === 2 ? w(15) : 1;
  const gain = Math.exp(w(8)) * (11 - d) * s ** -w(9) * (Math.exp(w(10) * (1 - r)) - 1) * hard;
  return s * (1 + gain);
}

// After a lapse some memory trace remains; never exceed the old stability.
function lapseStability(s: number, d: number, r: number): number {
  const next = w(11) * d ** -w(12) * ((s + 1) ** w(13) - 1) * Math.exp(w(14) * (1 - r));
  return Math.min(next, s);
}

interface Memory {
  readonly stability: number;
  readonly difficulty: number;
}

// States written by the old ladder have no S/D. Its scheduled interval is the
// best estimate of how long the memory was expected to last, so reuse it
// (relearning or unscheduled states start at 1 day) instead of resetting.
function memoryOf(prev: ConceptState): Memory {
  if (prev.stability !== undefined && prev.difficulty !== undefined) {
    return { stability: prev.stability, difficulty: prev.difficulty };
  }
  const last = prev.attempts[prev.attempts.length - 1];
  const scheduled = prev.dueAt && last ? (Date.parse(prev.dueAt) - Date.parse(last.at)) / DAY_MS : 1;
  const stability = prev.step >= 0 ? Math.max(1, scheduled) : 1;
  return { stability: prev.stability ?? stability, difficulty: prev.difficulty ?? initialDifficulty(3) };
}

// The last scheduled review sits exactly one interval before dueAt; measuring
// from there (not from the last attempt) ignores same-sitting cram attempts.
function elapsedDays(prev: ConceptState, mem: Memory, t: number): number {
  const lastReview = prev.dueAt ? Date.parse(prev.dueAt) - intervalDays(mem.stability) * DAY_MS : t;
  return Math.max(0, (t - lastReview) / DAY_MS);
}

function review(prev: ConceptState | undefined, kind: ConceptKind, g: Rating, t: number): Memory {
  if (!prev || prev.attempts.length === 0) {
    return { stability: initialStability(g, kind), difficulty: initialDifficulty(g) };
  }
  const mem = memoryOf(prev);
  const r = retrievability(elapsedDays(prev, mem, t), mem.stability);
  const stability = g === 1 ? lapseStability(mem.stability, mem.difficulty, r) : recallStability(mem.stability, mem.difficulty, r, g);
  return { stability: clamp(stability, 0.1, MAX_STABILITY), difficulty: nextDifficulty(mem.difficulty, g) };
}

export function nextState(prev: ConceptState | undefined, kind: ConceptKind, score: number, now: Date): ConceptState {
  const t = now.getTime();
  const attempts = [...(prev?.attempts ?? []), { at: iso(t), score }].slice(-MAX_ATTEMPTS);
  const g = ratingFor(score);
  const last = prev?.attempts[prev.attempts.length - 1];
  if (g > 1 && prev?.dueAt && last && t - Date.parse(last.at) < SAME_SESSION_MS) {
    return { ...prev, attempts, ...memoryOf(prev) };
  }
  const mem = review(prev, kind, g, t);
  // Misses are always back tomorrow, whatever the (shrunken) stability says.
  if (g === 1) return { attempts, step: -1, dueAt: iso(t + DAY_MS), ...mem };
  const step = (prev?.step ?? -1) < 0 ? 0 : (prev?.step ?? 0) + 1;
  return { attempts, step, dueAt: iso(t + intervalDays(mem.stability) * DAY_MS), ...mem };
}

export function isDue(state: ConceptState | undefined, now: Date): boolean {
  return !!state?.dueAt && Date.parse(state.dueAt) <= now.getTime();
}

// Fold a batch of results into a chapter. Unknown concept ids are ignored;
// several results for one concept (e.g. two quiz questions) are averaged.
export function applyResults(chapter: ChapterMastery, results: readonly ConceptResult[], now: Date): ChapterMastery {
  const byId = new Map<string, number[]>();
  for (const r of results) byId.set(r.conceptId, [...(byId.get(r.conceptId) ?? []), r.score]);
  const states = { ...chapter.states };
  for (const c of chapter.concepts) {
    const scores = byId.get(c.id);
    if (!scores) continue;
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    states[c.id] = nextState(states[c.id], c.kind, avg, now);
  }
  return { ...chapter, states, updatedAt: now.toISOString() };
}

export interface DueCard {
  readonly chapterKey: string;
  readonly chapterTitle: string;
  readonly concept: Concept;
}

export function dueCards(chapters: readonly ChapterMastery[], now: Date): DueCard[] {
  return chapters.flatMap((ch) =>
    ch.concepts
      .filter((c) => isDue(ch.states[c.id], now))
      .map((concept) => ({ chapterKey: ch.key, chapterTitle: ch.title, concept })),
  );
}

// Content-free list of due timestamps — lets the service worker badge the
// toolbar icon without decrypting any chapter data.
export function dueIndex(chapters: readonly ChapterMastery[]): string[] {
  return chapters.flatMap((ch) => Object.values(ch.states).flatMap((s) => (s.dueAt ? [s.dueAt] : [])));
}

export function countDue(index: readonly string[], now: Date): number {
  return index.filter((d) => Date.parse(d) <= now.getTime()).length;
}
