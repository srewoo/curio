import type { Rewards } from './rewards';

// Badges for real learning milestones, defined as data. Every metric counts
// correct or finished work — nothing is earned for just opening Curio.
export type BadgeMetric = 'lessons' | 'perfectQuizzes' | 'perfectExplains' | 'chapters' | 'bestStreak' | 'stars';

export interface BadgeDef {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly emoji: string;
  readonly metric: BadgeMetric;
  readonly atLeast: number;
}

export const BADGES: readonly BadgeDef[] = [
  { id: 'first-lesson', name: 'First lesson', description: 'Finished your first guided lesson', emoji: '🌱', metric: 'lessons', atLeast: 1 },
  { id: 'five-lessons', name: 'Keen learner', description: 'Finished 5 guided lessons', emoji: '📚', metric: 'lessons', atLeast: 5 },
  { id: 'twenty-lessons', name: 'Bookworm', description: 'Finished 20 guided lessons', emoji: '🐛', metric: 'lessons', atLeast: 20 },
  { id: 'great-explainer', name: 'Great explainer', description: 'Explained an idea back perfectly', emoji: '🗣️', metric: 'perfectExplains', atLeast: 1 },
  { id: 'little-teacher', name: 'Little teacher', description: 'Explained 10 ideas back perfectly', emoji: '🧑‍🏫', metric: 'perfectExplains', atLeast: 10 },
  { id: 'full-marks', name: 'Full marks', description: 'Got every question right in a quiz', emoji: '💯', metric: 'perfectQuizzes', atLeast: 1 },
  { id: 'chapter-master', name: 'Chapter master', description: 'Mastered every idea in a chapter', emoji: '🏆', metric: 'chapters', atLeast: 1 },
  { id: 'three-chapters', name: 'Triple master', description: 'Mastered 3 whole chapters', emoji: '👑', metric: 'chapters', atLeast: 3 },
  { id: 'streak-3', name: 'On a roll', description: 'Learnt something 3 days in a row', emoji: '🔥', metric: 'bestStreak', atLeast: 3 },
  { id: 'streak-7', name: 'Week streak', description: 'Learnt something 7 days in a row', emoji: '📅', metric: 'bestStreak', atLeast: 7 },
  { id: 'streak-30', name: 'Unstoppable', description: 'Learnt something 30 days in a row', emoji: '🚀', metric: 'bestStreak', atLeast: 30 },
  { id: 'stars-50', name: 'Star collector', description: 'Earned 50 stars', emoji: '⭐', metric: 'stars', atLeast: 50 },
  { id: 'stars-250', name: 'Superstar', description: 'Earned 250 stars', emoji: '🌟', metric: 'stars', atLeast: 250 },
];

export function metricValue(r: Rewards, metric: BadgeMetric): number {
  switch (metric) {
    case 'lessons':
      return r.counters.lessons;
    case 'perfectQuizzes':
      return r.counters.perfectQuizzes;
    case 'perfectExplains':
      return r.counters.perfectExplains;
    case 'chapters':
      return r.masteredChapters.length;
    case 'bestStreak':
      return r.bestStreak;
    case 'stars':
      return r.stars;
  }
}

// Award every badge whose criterion is now met; returns the newly earned ones.
export function awardBadges(r: Rewards, now: Date, defs: readonly BadgeDef[] = BADGES): { rewards: Rewards; earned: BadgeDef[] } {
  const have = new Set(r.badges.map((b) => b.id));
  const earned = defs.filter((d) => !have.has(d.id) && metricValue(r, d.metric) >= d.atLeast);
  if (earned.length === 0) return { rewards: r, earned };
  const at = now.toISOString();
  return { rewards: { ...r, badges: [...r.badges, ...earned.map((d) => ({ id: d.id, at }))] }, earned };
}

export const badgeById = (id: string): BadgeDef | undefined => BADGES.find((b) => b.id === id);
