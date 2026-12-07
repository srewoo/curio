import { describe, expect, it } from 'vitest';
import type { ChapterMastery } from '@/types/mastery';
import type { LearningPath } from '@/types/path';
import { advance, answer, currentConcept, lessonQueue, newResult, startLesson, toCheck } from './lesson';

const path: LearningPath = {
  chapterKey: 'k',
  createdAt: '2026-01-01T00:00:00Z',
  steps: ['a', 'b', 'c', 'd'].map((id) => ({ conceptId: id, objective: `I can ${id}`, prerequisites: [] })),
};
const now = new Date('2026-06-01T12:00:00Z');
const mastered = { attempts: [1, 1, 1, 1].map((score) => ({ at: '2026-05-31T00:00:00Z', score })), step: 3, dueAt: '2026-07-01T00:00:00Z' };

describe('lessonQueue', () => {
  it('takes unmastered ideas in path order, capped', () => {
    const m: ChapterMastery = { key: 'k', title: 't', concepts: [], states: { a: mastered }, updatedAt: '' };
    expect(lessonQueue(path, m, now)).toEqual(['b', 'c', 'd']);
    expect(lessonQueue(path, null, now, 2)).toEqual(['a', 'b']);
  });
  it('fills a pre-test lesson with the weakest mastered ideas', () => {
    const strong = { ...mastered, attempts: [1, 1, 1, 1, 1].map((score) => ({ at: '2026-05-31T00:00:00Z', score })) };
    const weaker = { ...mastered, attempts: [0.5, 1, 1, 1].map((score) => ({ at: '2026-05-31T00:00:00Z', score })) };
    const m: ChapterMastery = { key: 'k', title: 't', concepts: [], states: { a: strong, b: weaker, c: strong, d: strong }, updatedAt: '' };
    expect(lessonQueue(path, m, now, 3)).toEqual([]);
    expect(lessonQueue(path, m, now, 2, true)[0]).toBe('b');
  });

  it('includes a mastered idea once it is due for review', () => {
    const m: ChapterMastery = { key: 'k', title: 't', concepts: [], states: { a: { ...mastered, dueAt: '2026-05-01T00:00:00Z' } }, updatedAt: '' };
    expect(lessonQueue(path, m, now, 1)).toEqual(['a']);
  });
});

describe('lesson flow', () => {
  it('teach → check → right first time → next idea, scoring 1', () => {
    let s = startLesson(['a', 'b']);
    expect(currentConcept(s)).toBe('a');
    s = toCheck(s);
    const before = s;
    s = answer(s, true);
    expect(newResult(before, s)).toEqual({ conceptId: 'a', score: 1 });
    s = advance(s);
    expect(s.phase).toBe('teach');
    expect(currentConcept(s)).toBe('b');
  });

  it('re-teaches once after a miss, then scores 0.5 if right', () => {
    let s = toCheck(startLesson(['a']));
    const before = s;
    s = answer(s, false);
    expect(newResult(before, s)).toBeNull(); // not finished yet
    s = advance(s);
    expect(s).toMatchObject({ phase: 'teach', attempt: 2, index: 0 });
    s = answer(toCheck(s), true);
    expect(s.results).toEqual([{ conceptId: 'a', score: 0.5 }]);
    expect(advance(s).phase).toBe('done');
  });

  it('records 0 after two misses and moves on', () => {
    let s = toCheck(startLesson(['a', 'b']));
    s = advance(answer(s, false));
    s = answer(toCheck(s), false);
    expect(s.results).toEqual([{ conceptId: 'a', score: 0 }]);
    s = advance(s);
    expect(currentConcept(s)).toBe('b');
    expect(s.attempt).toBe(1);
  });

  it('is done straight away with nothing to learn, and ignores out-of-phase calls', () => {
    const s = startLesson([]);
    expect(s.phase).toBe('done');
    expect(currentConcept(s)).toBeNull();
    const t = startLesson(['a']);
    expect(answer(t, true)).toBe(t); // can't answer during teach
    expect(advance(t)).toBe(t);
  });
});
