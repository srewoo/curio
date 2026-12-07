import { useCallback, useEffect, useRef, useState } from 'react';
import { addStars, countEvent, EMPTY_REWARDS, loadRewards, markChapterMastered, saveRewards, type CounterName, type Rewards } from '@/lib/rewards/rewards';
import { awardBadges, type BadgeDef } from '@/lib/rewards/badges';

// Stars, streak, counters and badges for the learner. Every change re-checks
// badges, is saved immediately, and newly earned badges are kept for a toast.
export interface RewardsApi {
  readonly rewards: Rewards;
  readonly justEarned: readonly BadgeDef[];
  readonly earnStars: (stars: number) => void;
  readonly countEvent: (counter: CounterName) => void;
  readonly chapterMastered: (key: string, title: string) => void;
  readonly dismissBadges: () => void;
}

export function useRewards(): RewardsApi {
  const [rewards, setRewards] = useState<Rewards>(EMPTY_REWARDS);
  const [justEarned, setJustEarned] = useState<readonly BadgeDef[]>([]);
  const current = useRef<Rewards>(EMPTY_REWARDS);
  const loaded = useRef(false);

  useEffect(() => {
    void loadRewards().then((r) => {
      current.current = r;
      loaded.current = true;
      setRewards(r);
    });
  }, []);

  const apply = useCallback((update: (r: Rewards, now: Date) => Rewards) => {
    const now = new Date();
    const changed = update(current.current, now);
    if (changed === current.current) return;
    const { rewards: next, earned } = awardBadges(changed, now);
    current.current = next;
    setRewards(next);
    if (earned.length > 0) setJustEarned((e) => [...e, ...earned]);
    // Don't overwrite saved rewards with a pre-load empty state.
    if (loaded.current) void saveRewards(next);
  }, []);

  return {
    rewards,
    justEarned,
    earnStars: useCallback((stars: number) => apply((r, now) => addStars(r, stars, now)), [apply]),
    countEvent: useCallback((counter: CounterName) => apply((r) => countEvent(r, counter)), [apply]),
    chapterMastered: useCallback((key: string, title: string) => apply((r, now) => markChapterMastered(r, key, title, now)), [apply]),
    dismissBadges: useCallback(() => setJustEarned([]), []),
  };
}
