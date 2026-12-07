import { z } from 'zod';
import { readEncryptedJson, writeEncryptedJson } from '@/lib/storage/encrypted-json';

// Stars and a daily learning streak — light, honest motivation for young
// learners. Stars come only from correct work (lesson checks, quiz/puzzle
// answers, good explain-backs), never from just opening the app. Stored
// encrypted like other learning data; no content, just counts and dates.

export interface RewardCounters {
  readonly lessons: number; // guided lessons finished
  readonly perfectQuizzes: number;
  readonly perfectExplains: number;
}

export type CounterName = keyof RewardCounters;

export interface MasteredChapter {
  readonly key: string;
  readonly title: string;
  readonly at: string; // ISO, when every idea was first mastered
}

export interface Rewards {
  readonly stars: number;
  readonly days: readonly string[]; // local YYYY-MM-DD with any earned star, newest last, bounded
  readonly bestStreak: number;
  readonly counters: RewardCounters;
  readonly badges: readonly { readonly id: string; readonly at: string }[];
  readonly masteredChapters: readonly MasteredChapter[]; // for badges + certificates
}

export const EMPTY_REWARDS: Rewards = {
  stars: 0,
  days: [],
  bestStreak: 0,
  counters: { lessons: 0, perfectQuizzes: 0, perfectExplains: 0 },
  badges: [],
  masteredChapters: [],
};
const MAX_DAYS = 120;
const KEY = 'curio.rewards';

// Fields added after 1.5's first cut default, so earlier saved rewards load.
const count = z.number().int().min(0).default(0);
const schema = z.object({
  stars: z.number().int().min(0),
  days: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  bestStreak: z.number().int().min(0),
  counters: z.object({ lessons: count, perfectQuizzes: count, perfectExplains: count }).default({ lessons: 0, perfectQuizzes: 0, perfectExplains: 0 }),
  badges: z.array(z.object({ id: z.string().max(40), at: z.string().max(40) })).max(100).default([]),
  masteredChapters: z.array(z.object({ key: z.string().max(200), title: z.string().max(200), at: z.string().max(40) })).max(500).default([]),
});

export function dayOf(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function previousDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return dayOf(new Date(y!, m! - 1, d! - 1));
}

// Consecutive days ending today — or yesterday, so the streak isn't shown as
// broken before the child has had a chance to learn today.
export function currentStreak(r: Rewards, now: Date): number {
  const days = new Set(r.days);
  let day = dayOf(now);
  if (!days.has(day)) day = previousDay(day);
  let n = 0;
  while (days.has(day)) {
    n++;
    day = previousDay(day);
  }
  return n;
}

export function addStars(r: Rewards, stars: number, now: Date): Rewards {
  if (stars <= 0) return r;
  const today = dayOf(now);
  const days = r.days.includes(today) ? r.days : [...r.days, today].slice(-MAX_DAYS);
  const next = { ...r, stars: r.stars + Math.round(stars), days };
  return { ...next, bestStreak: Math.max(r.bestStreak, currentStreak(next, now)) };
}

export function countEvent(r: Rewards, counter: CounterName): Rewards {
  return { ...r, counters: { ...r.counters, [counter]: r.counters[counter] + 1 } };
}

// Once per chapter, ever (re-mastering after a lapse doesn't count twice).
export function markChapterMastered(r: Rewards, key: string, title: string, now: Date): Rewards {
  if (r.masteredChapters.some((c) => c.key === key)) return r;
  return { ...r, masteredChapters: [...r.masteredChapters, { key, title: title.slice(0, 200), at: now.toISOString() }] };
}

// Stars for a scored answer: 0..1 → 0..maxStars, rounded; a miss earns none.
export function starsFor(score: number, maxStars = 1): number {
  return score >= 0.5 ? Math.max(1, Math.round(score * maxStars)) : 0;
}

export async function loadRewards(): Promise<Rewards> {
  const raw = await readEncryptedJson<unknown>(KEY, EMPTY_REWARDS);
  const parsed = schema.safeParse(raw);
  return parsed.success ? parsed.data : EMPTY_REWARDS;
}

export async function saveRewards(r: Rewards): Promise<void> {
  await writeEncryptedJson(KEY, r);
}

export async function clearRewards(): Promise<void> {
  await writeEncryptedJson(KEY, EMPTY_REWARDS);
}
