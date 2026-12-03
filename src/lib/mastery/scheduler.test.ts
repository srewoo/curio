import { describe, expect, it } from 'vitest';
import type { ChapterMastery, ConceptKind, ConceptState } from '@/types/mastery';
import { applyResults, countDue, dueCards, dueIndex, isDue, nextState, PASS_SCORE, ratingFor } from './scheduler';

const DAY = 86_400_000;
const t0 = new Date('2026-01-01T09:00:00Z');
const at = (days: number): Date => new Date(t0.getTime() + days * DAY);
const daysUntil = (iso: string | null, from: Date): number => (Date.parse(iso!) - from.getTime()) / DAY;

// Review a concept `n` times, each exactly on the previous due date.
function onDueDates(kind: ConceptKind, score: number, n: number): ConceptState[] {
  const states: ConceptState[] = [nextState(undefined, kind, score, t0)];
  for (let i = 1; i < n; i++) {
    const prev = states[i - 1]!;
    states.push(nextState(prev, kind, score, new Date(prev.dueAt!)));
  }
  return states;
}
const intervals = (states: ConceptState[]): number[] =>
  states.map((s, i) => {
    const from = i === 0 ? t0 : new Date(states[i - 1]!.dueAt!);
    return daysUntil(s.dueAt, from);
  });

describe('ratingFor', () => {
  it('maps score bands to Again/Hard/Good and never to Easy', () => {
    expect([0, 0.59, 0.6, 0.74, 0.75, 0.94, 0.95, 1].map(ratingFor)).toEqual([1, 1, 2, 2, 3, 3, 3, 3]);
    expect(PASS_SCORE).toBe(0.6);
  });
});

describe('nextState', () => {
  it('first review per kind: fact < idea < skill, using FSRS initial stability', () => {
    const [fact, idea, skill] = (['fact', 'idea', 'skill'] as const).map((k) => nextState(undefined, k, 0.8, t0));
    expect(daysUntil(fact!.dueAt, t0)).toBe(2); // 3.7145 * 0.6
    expect(daysUntil(idea!.dueAt, t0)).toBe(4); // 3.7145 * 1.0
    expect(daysUntil(skill!.dueAt, t0)).toBe(4); // 3.7145 * 1.2 = 4.46
    expect(fact!.stability!).toBeLessThan(idea!.stability!);
    expect(idea!.stability!).toBeLessThan(skill!.stability!);
    expect(fact!.step).toBe(0);
    expect(fact!.difficulty).toBeGreaterThanOrEqual(1);
    expect(fact!.difficulty).toBeLessThanOrEqual(10);
  });

  it('intervals grow across spaced passes', () => {
    const iv = intervals(onDueDates('fact', 0.9, 5));
    for (let i = 1; i < iv.length; i++) expect(iv[i]).toBeGreaterThan(iv[i - 1]!);
    expect(onDueDates('fact', 0.9, 5).map((s) => s.step)).toEqual([0, 1, 2, 3, 4]);
  });

  it('Good > Hard intervals; a perfect score is treated as Good, at the first and a later review', () => {
    const first = [0.65, 0.85, 1].map((sc) => daysUntil(nextState(undefined, 'idea', sc, t0).dueAt, t0));
    expect(first[2]).toBe(first[1]);
    expect(first[1]).toBeGreaterThan(first[0]!);
    const base = nextState(undefined, 'idea', 0.85, t0);
    const later = [0.65, 0.85, 1].map((sc) => daysUntil(nextState(base, 'idea', sc, new Date(base.dueAt!)).dueAt, new Date(base.dueAt!)));
    expect(later[2]).toBe(later[1]);
    expect(later[1]).toBeGreaterThan(later[0]!);
  });

  it('a miss is due tomorrow, step -1, stability shrinks and difficulty rises', () => {
    const before = onDueDates('idea', 0.85, 3)[2]!;
    const when = new Date(before.dueAt!);
    const s = nextState(before, 'idea', 0.2, when);
    expect(s.step).toBe(-1);
    expect(daysUntil(s.dueAt, when)).toBe(1);
    expect(s.stability!).toBeLessThan(before.stability!);
    expect(s.difficulty!).toBeGreaterThan(before.difficulty!);
    expect(nextState(s, 'idea', 1, at(100)).step).toBe(0); // relearned
  });

  it('a first-ever miss is also due tomorrow', () => {
    const s = nextState(undefined, 'skill', 0, t0);
    expect(s.step).toBe(-1);
    expect(daysUntil(s.dueAt, t0)).toBe(1);
  });

  it('migrates legacy states (no stability) from their scheduled interval', () => {
    // Old ladder: reviewed at t0 on step 2 of fact ladder, due 7 days later.
    const legacy: ConceptState = { attempts: [{ at: t0.toISOString(), score: 1 }], step: 2, dueAt: at(7).toISOString() };
    const s = nextState(legacy, 'fact', 0.85, at(7));
    expect(s.stability).toBeGreaterThan(7); // grew from ~7 days, not reset
    expect(daysUntil(s.dueAt, at(7))).toBeGreaterThan(7);
    expect(s.step).toBe(3);
    expect(s.difficulty).toBeDefined();
  });

  it('legacy relearning state restarts small but keeps working', () => {
    const legacy: ConceptState = { attempts: [{ at: t0.toISOString(), score: 0 }], step: -1, dueAt: at(1).toISOString() };
    const s = nextState(legacy, 'fact', 0.85, at(1));
    expect(s.step).toBe(0);
    expect(daysUntil(s.dueAt, at(1))).toBeLessThan(7);
  });

  it('a same-sitting pass is recorded but does not push the review out or grow stability', () => {
    const first = nextState(undefined, 'fact', 1, t0);
    const again = nextState(first, 'fact', 1, new Date(t0.getTime() + 3_600_000));
    expect(again.dueAt).toBe(first.dueAt);
    expect(again.stability).toBe(first.stability);
    expect(again.step).toBe(first.step);
    expect(again.attempts).toHaveLength(2);
  });

  it('a same-sitting miss still counts as a lapse', () => {
    const first = nextState(undefined, 'fact', 1, t0);
    const miss = nextState(first, 'fact', 0.1, new Date(t0.getTime() + 3_600_000));
    expect(miss.step).toBe(-1);
  });

  it('caps the interval at 180 days', () => {
    const states = onDueDates('skill', 1, 6);
    expect(Math.max(...intervals(states))).toBe(180);
    expect(daysUntil(states[5]!.dueAt, new Date(states[4]!.dueAt!))).toBe(180);
  });

  it('never schedules sooner than one day', () => {
    const s = nextState(undefined, 'fact', 0.65, t0); // 0.4872 * 0.6 ~ 0.3 days of stability
    expect(daysUntil(s.dueAt, t0)).toBeGreaterThanOrEqual(1);
  });

  it('keeps at most five attempts', () => {
    let s = nextState(undefined, 'fact', 1, t0);
    for (let i = 1; i <= 7; i++) s = nextState(s, 'fact', 1, at(i * 10));
    expect(s.attempts).toHaveLength(5);
  });
});

describe('chapter helpers', () => {
  const chapter: ChapterMastery = {
    key: 'water',
    title: 'Water',
    concepts: [
      { id: 'c1', name: 'Evaporation', kind: 'idea', front: '?', back: '!' },
      { id: 'c2', name: 'Condensation', kind: 'fact', front: '?', back: '!' },
    ],
    states: {},
    updatedAt: '',
  };

  it('applyResults averages per concept and ignores unknown ids', () => {
    const next = applyResults(chapter, [
      { conceptId: 'c1', score: 1 },
      { conceptId: 'c1', score: 0 },
      { conceptId: 'zz', score: 1 },
    ], t0);
    expect(next.states.c1?.attempts[0]?.score).toBe(0.5);
    expect(next.states.c1?.step).toBe(-1); // 0.5 < pass
    expect(next.states.c2).toBeUndefined();
  });

  it('dueCards / dueIndex / countDue agree on what is due', () => {
    const next = applyResults(chapter, [{ conceptId: 'c2', score: 0.2 }], t0); // miss: due in 1 day
    expect(dueCards([next], at(0.5))).toHaveLength(0);
    expect(dueCards([next], at(1))).toHaveLength(1);
    expect(isDue(next.states.c2, at(1))).toBe(true);
    expect(countDue(dueIndex([next]), at(1))).toBe(1);
    expect(countDue(dueIndex([next]), at(0.5))).toBe(0);
  });
});
