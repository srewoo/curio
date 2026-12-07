import { describe, expect, it } from 'vitest';
import { addStars, currentStreak, dayOf, EMPTY_REWARDS, starsFor } from './rewards';

const at = (y: number, m: number, d: number): Date => new Date(y, m - 1, d, 12);

describe('rewards', () => {
  it('adds stars and records the day once', () => {
    let r = addStars(EMPTY_REWARDS, 2, at(2026, 3, 1));
    r = addStars(r, 1, at(2026, 3, 1));
    expect(r.stars).toBe(3);
    expect(r.days).toEqual(['2026-03-01']);
  });

  it('ignores zero stars (no streak credit for nothing)', () => {
    expect(addStars(EMPTY_REWARDS, 0, at(2026, 3, 1))).toBe(EMPTY_REWARDS);
  });

  it('counts a streak across month ends, and keeps it alive until today ends', () => {
    let r = EMPTY_REWARDS;
    for (const d of [at(2026, 2, 27), at(2026, 2, 28), at(2026, 3, 1)]) r = addStars(r, 1, d);
    expect(currentStreak(r, at(2026, 3, 1))).toBe(3);
    expect(currentStreak(r, at(2026, 3, 2))).toBe(3); // not learnt yet today
    expect(currentStreak(r, at(2026, 3, 3))).toBe(0); // missed a whole day
    expect(r.bestStreak).toBe(3);
  });

  it('keeps the best streak after a break', () => {
    let r = EMPTY_REWARDS;
    for (const d of [at(2026, 1, 1), at(2026, 1, 2), at(2026, 1, 10)]) r = addStars(r, 1, d);
    expect(currentStreak(r, at(2026, 1, 10))).toBe(1);
    expect(r.bestStreak).toBe(2);
  });

  it('maps scores to stars', () => {
    expect(starsFor(0)).toBe(0);
    expect(starsFor(0.4)).toBe(0);
    expect(starsFor(0.5)).toBe(1);
    expect(starsFor(1, 3)).toBe(3);
  });

  it('formats local days', () => {
    expect(dayOf(at(2026, 12, 7))).toBe('2026-12-07');
  });
});

import { awardBadges, BADGES } from './badges';
import { countEvent, markChapterMastered } from './rewards';

describe('badges', () => {
  const now = new Date(2026, 5, 1, 12);

  it('awards a badge once its metric is met, and only once', () => {
    let r = countEvent(EMPTY_REWARDS, 'lessons');
    const first = awardBadges(r, now);
    expect(first.earned.map((b) => b.id)).toEqual(['first-lesson']);
    r = first.rewards;
    expect(awardBadges(r, now).earned).toEqual([]);
  });

  it('awards nothing for an empty profile', () => {
    expect(awardBadges(EMPTY_REWARDS, now).earned).toEqual([]);
  });

  it('counts each mastered chapter once', () => {
    let r = markChapterMastered(EMPTY_REWARDS, 'water', 'The Water Cycle', now);
    r = markChapterMastered(r, 'water', 'The Water Cycle', now);
    expect(r.masteredChapters).toHaveLength(1);
    expect(awardBadges(r, now).earned.map((b) => b.id)).toContain('chapter-master');
  });

  it('awards streak and star badges from rewards data', () => {
    let r = EMPTY_REWARDS;
    for (let d = 1; d <= 3; d++) r = addStars(r, 20, new Date(2026, 5, d, 12));
    const ids = awardBadges(r, now).earned.map((b) => b.id);
    expect(ids).toEqual(expect.arrayContaining(['streak-3', 'stars-50']));
  });

  it('has unique badge ids', () => {
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
  });
});
