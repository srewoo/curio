import { useState } from 'react';
import { useCurio } from '@/state/store';
import { BADGES } from '@/lib/rewards/badges';
import { currentStreak } from '@/lib/rewards/rewards';
import { getMastery } from '@/lib/mastery/store';
import { certificateHtml, printHtml } from '@/lib/export/certificate';

// Dashboard: badges (earned and still to earn) and a printable certificate for
// every chapter mastered.
export function AchievementsCard(): JSX.Element {
  const { rewards } = useCurio();
  const [name, setName] = useState('');
  const earned = new Map(rewards.badges.map((b) => [b.id, b.at]));
  const streak = currentStreak(rewards, new Date());

  async function printCertificate(key: string, title: string, at: string): Promise<void> {
    const m = await getMastery(key);
    printHtml(certificateHtml({ chapterTitle: title, ideas: m?.concepts.map((c) => c.name) ?? [], masteredAt: new Date(at), name }));
  }

  return (
    <div className="curio-card p-5 mb-4 print:hidden">
      <div className="flex items-baseline gap-3 mb-3">
        <div className="text-sm font-medium">Achievements</div>
        <div className="text-xs text-ink-3">⭐ {rewards.stars} stars · 🔥 {streak} day streak (best {rewards.bestStreak})</div>
      </div>
      <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">
        {BADGES.map((b) => {
          const at = earned.get(b.id);
          return (
            <li key={b.id} className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 ${at ? 'border-sage-line bg-sage-tint' : 'border-line opacity-60'}`} title={b.description}>
              <span className={`text-xl ${at ? '' : 'grayscale'}`} aria-hidden>{b.emoji}</span>
              <span className="min-w-0">
                <span className="block text-xs font-medium truncate">{b.name}</span>
                <span className="block text-[11px] text-ink-3 truncate">{at ? `Earned ${new Date(at).toLocaleDateString()}` : b.description}</span>
              </span>
            </li>
          );
        })}
      </ul>

      <div className="text-sm font-medium mb-1">Certificates</div>
      {rewards.masteredChapters.length === 0 ? (
        <p className="text-xs text-ink-3">Master every idea in a chapter to earn a certificate you can print.</p>
      ) : (
        <>
          <input
            className="curio-input text-xs w-full max-w-xs mb-2"
            placeholder="Name to print (optional, not saved)"
            aria-label="Name to print on the certificate"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <ul className="flex flex-col gap-1.5">
            {rewards.masteredChapters.map((c) => (
              <li key={c.key} className="flex items-center gap-2 text-sm">
                <span aria-hidden>🏆</span>
                <span className="flex-1 truncate">{c.title}</span>
                <span className="text-xs text-ink-3">{new Date(c.at).toLocaleDateString()}</span>
                <button className="curio-btn py-1 px-2.5 text-xs" onClick={() => void printCertificate(c.key, c.title, c.at)}>Print certificate</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
