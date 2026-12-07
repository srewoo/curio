import { describe, expect, it } from 'vitest';
import type { ChapterMastery, Concept, ConceptState } from '@/types/mastery';
import type { LearningPath } from '@/types/path';
import { pathPercent, recommend, repairPath, stepStatus, teachPrompt } from './path';

const now = new Date('2026-05-01T10:00:00Z');
const past = '2026-04-01T10:00:00Z';
const future = '2026-06-01T10:00:00Z';
const concepts: Concept[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase(), kind: 'idea', front: 'f', back: 'b' }));
const st = (scores: number[], dueAt: string | null = future): ConceptState => ({
  attempts: scores.map((score) => ({ at: past, score })), step: 0, dueAt,
});
const chapter = (states: Record<string, ConceptState>): ChapterMastery => ({ key: 'k', title: 'T', concepts, states, updatedAt: past });
const path: LearningPath = {
  chapterKey: 'k',
  createdAt: past,
  steps: repairPath(
    [
      { conceptId: 'a', objective: 'I can A', prerequisites: [] },
      { conceptId: 'b', objective: 'I can B', prerequisites: ['a'] },
      { conceptId: 'c', objective: 'I can C', prerequisites: ['b', 'a'] },
    ],
    concepts,
  ),
};

describe('repairPath', () => {
  it('drops unknown/duplicate ids, forward prereqs, and appends forgotten concepts', () => {
    const steps = repairPath(
      [
        { conceptId: 'b', objective: '', prerequisites: ['a', 'b'] },
        { conceptId: 'zz', objective: 'x', prerequisites: [] },
        { conceptId: 'a', objective: 'I can A', prerequisites: ['b', 'b'] },
        { conceptId: 'b', objective: 'dup', prerequisites: [] },
      ],
      concepts,
    );
    expect(steps.map((s) => s.conceptId)).toEqual(['b', 'a', 'c', 'd']);
    expect(steps[0]!.prerequisites).toEqual([]); // 'a' came later; self dropped
    expect(steps[0]!.objective).toBe('I can explain B.');
    expect(steps[1]!.prerequisites).toEqual(['b']);
  });
});

describe('stepStatus', () => {
  it('classifies steps', () => {
    const ch = chapter({ a: st([1, 1, 1]), b: st([0.6]) });
    expect(stepStatus(path.steps[0]!, ch, now)).toBe('mastered');
    expect(stepStatus(path.steps[1]!, ch, now)).toBe('learning');
    expect(stepStatus(path.steps[2]!, ch, now)).toBe('ready'); // a and b ≥ 0.5
    expect(stepStatus(path.steps[2]!, chapter({}), now)).toBe('later');
    expect(stepStatus(path.steps[0]!, chapter({ a: st([1, 1, 1], past) }), now)).toBe('due');
  });
});

describe('recommend', () => {
  it('shores up the weakest prerequisite of a struggling concept first', () => {
    const ch = chapter({ a: st([0.6]), b: st([1, 1, 1]), c: st([0, 0.2]) });
    expect(recommend(path, ch, now)).toEqual({ conceptId: 'a', reason: 'shore-up' });
  });
  it('then due reviews, then in-progress, then next', () => {
    expect(recommend(path, chapter({ a: st([1, 1, 1], past), b: st([0.6]) }), now)).toEqual({ conceptId: 'a', reason: 'due' });
    expect(recommend(path, chapter({ a: st([1, 1, 1]), b: st([0.6]) }), now)).toEqual({ conceptId: 'b', reason: 'continue' });
    expect(recommend(path, chapter({}), now)).toEqual({ conceptId: 'a', reason: 'next' });
  });
  it('is done when everything is mastered', () => {
    const all = Object.fromEntries(concepts.map((c) => [c.id, st([1, 1, 1])]));
    expect(recommend(path, chapter(all), now)).toEqual({ conceptId: null, reason: 'done' });
    expect(pathPercent(path, chapter(all))).toBe(100);
  });
});

describe('teachPrompt', () => {
  it('asks the tutor to teach one concept step by step', () => {
    expect(teachPrompt('Evaporation')).toBe('Teach me about "Evaporation" from this chapter, step by step.');
  });
});
