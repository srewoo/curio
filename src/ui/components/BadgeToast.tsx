import { useEffect } from 'react';
import { useCurio } from '@/state/store';

// Celebrates newly earned badges for a few seconds.
export function BadgeToast(): JSX.Element | null {
  const { justEarned, dismissBadges } = useCurio();
  useEffect(() => {
    if (justEarned.length === 0) return;
    const t = setTimeout(dismissBadges, 6000);
    return () => clearTimeout(t);
  }, [justEarned, dismissBadges]);
  if (justEarned.length === 0) return null;
  return (
    <div className="fixed bottom-5 right-5 z-50 curio-card shadow-lg p-4 max-w-xs bg-sage-tint border-sage-line" role="status" aria-live="polite">
      {justEarned.map((b) => (
        <div key={b.id} className="flex items-center gap-3 mb-1 last:mb-0">
          <span className="text-2xl" aria-hidden>{b.emoji}</span>
          <div>
            <div className="text-sm font-medium">New badge: {b.name}</div>
            <div className="text-xs text-ink-2">{b.description}</div>
          </div>
        </div>
      ))}
      <button className="text-xs text-ink-3 underline mt-2" onClick={dismissBadges}>Nice!</button>
    </div>
  );
}
