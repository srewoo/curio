import { useCurio } from '@/state/store';
import { currentStreak } from '@/lib/rewards/rewards';

// Stars + day streak, earned only from correct work.
export function StarsBadge({ big = false }: { big?: boolean }): JSX.Element {
  const { rewards } = useCurio();
  const streak = currentStreak(rewards, new Date());
  const size = big ? 'text-sm px-3 py-1.5' : 'text-[11px] px-2.5 py-1';
  return (
    <span className={`inline-flex items-center gap-2 rounded-full border border-line bg-paper-2 whitespace-nowrap ${size}`} title="Stars come from right answers. Learn something every day to grow your streak!">
      <span aria-label={`${rewards.stars} stars`}>⭐ {rewards.stars}</span>
      {streak > 0 && <span aria-label={`${streak} day streak`}>🔥 {streak} day{streak === 1 ? '' : 's'}</span>}
    </span>
  );
}
