import { dayOf } from '@/lib/rewards/rewards';

// Exam-date pacing: a family sets a test date for a chapter; Curio compares
// ideas learnt so far with where a steady pace would be, says whether the child
// is on track, and how many ideas a day to learn. The day before the test is
// kept for review, so learning is planned to finish by then.

export interface StudyGoal {
  readonly chapterKey: string;
  readonly examDate: string; // local YYYY-MM-DD
  readonly setAt: string; // local YYYY-MM-DD the goal was set
}

export type PaceStatus = 'done' | 'on-track' | 'slightly-behind' | 'behind' | 'review-time' | 'exam-passed';

export interface Pace {
  readonly status: PaceStatus;
  readonly daysLeft: number; // calendar days until the test (0 = today)
  readonly remaining: number; // ideas not yet learnt
  readonly perDay: number; // ideas a day to finish the day before the test
  readonly expected: number; // ideas a steady pace would have learnt by now
}

const DAY_MS = 86_400_000;
const parseDay = (d: string): number => {
  const [y, m, dd] = d.split('-').map(Number);
  return Date.UTC(y!, m! - 1, dd!);
};
export const daysBetween = (from: string, to: string): number => Math.round((parseDay(to) - parseDay(from)) / DAY_MS);

export const isDay = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parseDay(s));

// `learnt` = ideas answered at least half right once (see mastery.unstudiedConcepts).
export function computePace(goal: StudyGoal, total: number, learnt: number, now: Date): Pace {
  const today = dayOf(now);
  const daysLeft = daysBetween(today, goal.examDate);
  const remaining = Math.max(0, total - learnt);
  if (daysLeft < 0) return { status: 'exam-passed', daysLeft, remaining, perDay: 0, expected: total };
  if (remaining === 0) return { status: daysLeft <= 2 ? 'review-time' : 'done', daysLeft, remaining, perDay: 0, expected: total };

  const learnDays = Math.max(1, daysLeft); // finish by the day before the test
  const perDay = Math.ceil(remaining / learnDays);
  // Steady pace from the day the goal was set to the day before the test.
  const span = Math.max(1, daysBetween(goal.setAt, goal.examDate) - 1);
  const elapsed = Math.min(span, Math.max(0, daysBetween(goal.setAt, today)));
  const expected = Math.round((total * elapsed) / span);
  const behindBy = expected - learnt;
  const status: PaceStatus = behindBy <= 0 ? 'on-track' : behindBy / total <= 0.25 ? 'slightly-behind' : 'behind';
  return { status, daysLeft, remaining, perDay, expected };
}

// How many ideas today's lesson should teach.
export function lessonSizeFor(pace: Pace | null, base: number): number {
  if (!pace || pace.perDay === 0) return base;
  return Math.min(6, Math.max(base, pace.perDay));
}

// Two days or fewer before the test: lessons switch to reviewing weak ideas.
export const isExamSoon = (pace: Pace | null): boolean => !!pace && pace.daysLeft >= 0 && pace.daysLeft <= 2;

export function paceMessage(p: Pace): string {
  const when = p.daysLeft === 0 ? 'today' : p.daysLeft === 1 ? 'tomorrow' : `in ${p.daysLeft} days`;
  const ideas = (n: number): string => `${n} idea${n === 1 ? '' : 's'}`;
  switch (p.status) {
    case 'exam-passed':
      return 'That test date has passed. Set a new one if there is another test coming.';
    case 'done':
      return `Every idea learnt, and the test is ${when}. Keep reviewing to make it stick.`;
    case 'review-time':
      return `The test is ${when} — every idea is learnt. Today's lessons review your weakest ideas.`;
    case 'on-track':
      return `On track! The test is ${when}. Learn about ${ideas(p.perDay)} a day to finish in time.`;
    case 'slightly-behind':
      return `A little behind — the test is ${when}. Learn ${ideas(p.perDay)} a day to catch up.`;
    case 'behind':
      return `Behind — the test is ${when} and ${ideas(p.remaining)} are still to learn. Aim for ${ideas(p.perDay)} a day.`;
  }
}
