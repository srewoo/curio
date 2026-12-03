import { describe, expect, it } from 'vitest';
import { attemptsLeft, EMPTY_LOCK, loadPinLock, nextLockState, remainingMs, savePinLock, type PinLockState } from './pin-lock';

const MIN = 60_000;

function failTimes(n: number, now: number, start: PinLockState = EMPTY_LOCK): PinLockState {
  let s = start;
  for (let i = 0; i < n; i++) s = nextLockState(s, false, now);
  return s;
}

describe('pin lock state machine', () => {
  it('does not lock before the 5th failure', () => {
    const s = failTimes(4, 0);
    expect(s).toEqual({ fails: 4, lockedUntil: null });
    expect(attemptsLeft(s)).toBe(1);
  });

  it('locks 60s on the 5th failure', () => {
    expect(failTimes(5, 1000)).toEqual({ fails: 5, lockedUntil: 1000 + MIN });
  });

  it('doubles on each further failure', () => {
    const mins = [6, 7, 8, 9].map((n) => (failTimes(n, 0).lockedUntil ?? 0) / MIN);
    expect(mins).toEqual([2, 4, 8, 16]);
  });

  it('caps at 60 minutes', () => {
    expect(failTimes(20, 0).lockedUntil).toBe(60 * MIN);
  });

  it('resets on success', () => {
    expect(nextLockState(failTimes(7, 0), true, 5)).toEqual(EMPTY_LOCK);
  });

  it('remainingMs counts down and floors at 0', () => {
    const s = failTimes(5, 0);
    expect(remainingMs(s, 10_000)).toBe(50_000);
    expect(remainingMs(s, MIN)).toBe(0);
    expect(remainingMs(s, 2 * MIN)).toBe(0);
    expect(remainingMs(EMPTY_LOCK, 0)).toBe(0);
  });

  it('storage wrappers fail safe without chrome', async () => {
    expect(await loadPinLock()).toEqual(EMPTY_LOCK);
    await expect(savePinLock(failTimes(5, 0))).resolves.toBeUndefined();
  });
});
