import type { ChapterMastery } from '@/types/mastery';
import type { LearningPath } from '@/types/path';
import type { ConceptResult } from '@/types/mastery';
import { isMastered, masteryOf } from '@/lib/mastery/mastery';
import { isDue } from '@/lib/mastery/scheduler';

// Guided lesson: Curio leads. For each idea in path order it teaches a short
// mini-lesson, asks one check question, and gives feedback. A miss is re-taught
// once in a different way with a fresh question before moving on. Pure state
// machine; the UI drives it and generate.ts supplies the content.

export type LessonPhase = 'teach' | 'check' | 'feedback' | 'done';

export interface LessonState {
  readonly queue: readonly string[]; // concept ids for this lesson
  readonly index: number; // position in queue
  readonly phase: LessonPhase;
  readonly attempt: 1 | 2; // 2 = re-teaching after a miss
  readonly lastCorrect: boolean | null;
  readonly results: readonly ConceptResult[];
}

export const LESSON_SIZE = 3; // ideas per sitting — short enough to finish

// Ideas still to learn (not mastered, or due for review), in teaching order.
// Right before a test (`examSoon`), spare places go to the weakest of the rest,
// so lessons become revision instead of "nothing to learn".
export function lessonQueue(path: LearningPath, mastery: ChapterMastery | null, now: Date, size = LESSON_SIZE, examSoon = false): string[] {
  const states = mastery?.states ?? {};
  const ids = path.steps.map((s) => s.conceptId);
  const open = ids.filter((id) => !isMastered(states[id]) || (states[id] !== undefined && isDue(states[id]!, now)));
  if (!examSoon || open.length >= size) return open.slice(0, size);
  const rest = ids.filter((id) => !open.includes(id)).sort((a, b) => masteryOf(states[a]) - masteryOf(states[b]));
  return [...open, ...rest].slice(0, size);
}

export function startLesson(queue: readonly string[]): LessonState {
  return { queue, index: 0, phase: queue.length > 0 ? 'teach' : 'done', attempt: 1, lastCorrect: null, results: [] };
}

export const currentConcept = (s: LessonState): string | null => (s.phase === 'done' ? null : s.queue[s.index] ?? null);

// The mini-lesson has been read: show its check question.
export function toCheck(s: LessonState): LessonState {
  return s.phase === 'teach' ? { ...s, phase: 'check' } : s;
}

// Score per idea: right first time 1, right after re-teaching 0.5, else 0.
// Recorded once, when the idea is finished.
export function answer(s: LessonState, correct: boolean): LessonState {
  if (s.phase !== 'check') return s;
  const id = s.queue[s.index]!;
  const finished = correct || s.attempt === 2;
  const score = correct ? (s.attempt === 1 ? 1 : 0.5) : 0;
  return {
    ...s,
    phase: 'feedback',
    lastCorrect: correct,
    results: finished ? [...s.results, { conceptId: id, score }] : s.results,
  };
}

// After feedback: re-teach a first miss, else move to the next idea.
export function advance(s: LessonState): LessonState {
  if (s.phase !== 'feedback') return s;
  if (s.lastCorrect === false && s.attempt === 1) return { ...s, phase: 'teach', attempt: 2, lastCorrect: null };
  const index = s.index + 1;
  return index >= s.queue.length
    ? { ...s, index, phase: 'done', attempt: 1, lastCorrect: null }
    : { ...s, index, phase: 'teach', attempt: 1, lastCorrect: null };
}

// The result just finished by the last answer() call, if any (to record it).
export function newResult(before: LessonState, after: LessonState): ConceptResult | null {
  return after.results.length > before.results.length ? after.results[after.results.length - 1]! : null;
}
