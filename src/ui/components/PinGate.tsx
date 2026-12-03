import { useEffect, useState } from 'react';
import { hashPin, needsRehash, verifyPin } from '@/lib/util/pin';
import {
  attemptsLeft, clearPinLock, EMPTY_LOCK, loadPinLock, nextLockState, remainingMs, savePinLock,
  type PinLockState,
} from '@/lib/util/pin-lock';
import { Brand } from './Brand';

// Settings lock (PRD §6.8). A forgotten PIN can be reset only by also clearing
// the API key — so a child can't bypass the lock and keep using the tutor.
function formatCountdown(ms: number): string {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function PinGate({
  pinHash,
  onRehash,
  onUnlock,
  onCancel,
  onForgot,
}: {
  pinHash: string;
  // Called after a successful unlock when the stored hash is legacy/weak, so the caller can persist the upgrade.
  onRehash?: (newHash: string) => void;
  onUnlock: () => void;
  onCancel: () => void;
  onForgot: () => Promise<void>;
}): JSX.Element {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmForgot, setConfirmForgot] = useState(false);
  const [lock, setLock] = useState<PinLockState>(EMPTY_LOCK);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void loadPinLock().then((s) => { if (alive) setLock(s); });
    return () => { alive = false; };
  }, []);

  const left = remainingMs(lock, now);
  const locked = left > 0;

  // Tick only while locked so the countdown is live without a permanent timer.
  useEffect(() => {
    if (!locked) return undefined;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [locked]);

  async function submit(): Promise<void> {
    // busy blocks parallel guesses; re-check the lock against the clock, not stale render state.
    if (busy || remainingMs(lock, Date.now()) > 0 || !pin) return;
    setBusy(true);
    try {
      const ok = await verifyPin(pin, pinHash);
      const next = nextLockState(lock, ok, Date.now());
      setLock(next);
      setNow(Date.now());
      if (ok) {
        await clearPinLock();
        if (needsRehash(pinHash)) onRehash?.(await hashPin(pin));
        onUnlock();
      } else {
        await savePinLock(next);
        setError("That PIN didn't match.");
        setPin('');
      }
    } finally {
      setBusy(false);
    }
  }

  const remaining = attemptsLeft(lock);
  const status = locked
    ? `Too many tries — try again in ${formatCountdown(left)}`
    : error
      ? `${error}${remaining <= 2 && lock.fails > 0 ? ` ${remaining} ${remaining === 1 ? 'try' : 'tries'} left before a timeout.` : ''}`
      : '';

  return (
    <div>
      <Brand title="Grown-ups only" tag="Enter the Settings PIN" icon="lock" />
      <div className="flex gap-2 max-w-xs">
        <input
          className="curio-input flex-1 font-mono tracking-[0.3em]"
          type="password"
          inputMode="numeric"
          autoFocus
          aria-label="Settings PIN"
          maxLength={6}
          disabled={locked}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          onKeyDown={(e) => { if (e.key === 'Enter') void submit(); }}
        />
        <button className="curio-btn curio-btn-primary" disabled={locked || busy} onClick={() => void submit()}>Unlock</button>
      </div>
      <p className="text-sm text-amber-ink mt-2" role="status" aria-live="polite">{status}</p>
      <div className="flex items-center gap-4 mt-6 text-xs">
        <button className="curio-btn" onClick={onCancel}>Back</button>
        {!confirmForgot ? (
          <button className="text-ink-3 hover:text-ink underline" onClick={() => setConfirmForgot(true)}>Forgot PIN?</button>
        ) : (
          <span className="flex items-center gap-2 text-ink-2">
            This removes the PIN <b>and the API key</b>.
            <button className="curio-btn py-1 px-2 text-xs" onClick={() => void onForgot()}>Reset</button>
            <button className="curio-btn py-1 px-2 text-xs" onClick={() => setConfirmForgot(false)}>Cancel</button>
          </span>
        )}
      </div>
    </div>
  );
}
