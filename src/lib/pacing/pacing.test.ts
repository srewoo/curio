import { describe, expect, it } from 'vitest';
import { computePace, daysBetween, isExamSoon, lessonSizeFor, paceMessage, type StudyGoal } from './pacing';

const goal: StudyGoal = { chapterKey: 'k', setAt: '2026-03-01', examDate: '2026-03-11' };
const on = (d: number): Date => new Date(2026, 2, d, 12); // March d, local noon

describe('computePace', () => {
  it('counts calendar days across month ends', () => {
    expect(daysBetween('2026-02-27', '2026-03-02')).toBe(3);
  });

  it('is on track at the start and plans ideas per day to finish the day before', () => {
    const p = computePace(goal, 9, 0, on(1));
    expect(p).toMatchObject({ status: 'on-track', daysLeft: 10, remaining: 9, perDay: 1, expected: 0 });
  });

  it('flags slightly behind and behind against a steady pace', () => {
    // Day 6 of a 9-day learning span → steady pace expects 6 of 9 ideas.
    expect(computePace(goal, 9, 5, on(7)).status).toBe('slightly-behind');
    expect(computePace(goal, 9, 1, on(7))).toMatchObject({ status: 'behind', perDay: 2 });
    expect(computePace(goal, 9, 7, on(7)).status).toBe('on-track');
  });

  it('switches to review when everything is learnt close to the test', () => {
    expect(computePace(goal, 9, 9, on(4)).status).toBe('done');
    const p = computePace(goal, 9, 9, on(10));
    expect(p.status).toBe('review-time');
    expect(isExamSoon(p)).toBe(true);
  });

  it('handles the test day and a passed test', () => {
    expect(computePace(goal, 9, 3, on(11))).toMatchObject({ daysLeft: 0, perDay: 6 });
    expect(computePace(goal, 9, 3, on(12)).status).toBe('exam-passed');
  });

  it('sizes lessons from the plan, within limits', () => {
    expect(lessonSizeFor(null, 3)).toBe(3);
    expect(lessonSizeFor(computePace(goal, 9, 1, on(7)), 3)).toBe(3);
    expect(lessonSizeFor(computePace(goal, 30, 0, on(10)), 3)).toBe(6);
  });

  it('writes a message for every status', () => {
    for (const d of [1, 7, 10, 12]) expect(paceMessage(computePace(goal, 9, d === 10 ? 9 : 1, on(d)))).toMatch(/\w/);
  });
});
