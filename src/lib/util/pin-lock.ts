// Brute-force throttle for the Settings PIN. State lives in chrome.storage.local
// so closing/reopening the panel doesn't reset it. Pure helpers are separate
// from the storage wrappers so they can be tested without chrome.

export interface PinLockState {
  readonly fails: number;
  readonly lockedUntil: number | null;
}

export const PIN_LOCK_KEY = 'curio.pinLock';
export const FREE_ATTEMPTS = 5;
const BASE_LOCK_MS = 60_000;
const MAX_LOCK_MS = 60 * 60_000;

export const EMPTY_LOCK: PinLockState = { fails: 0, lockedUntil: null };

// 5th wrong PIN locks 1 min; each further wrong one doubles it (2, 4, ... 60 min cap).
export function nextLockState(state: PinLockState, correct: boolean, nowMs: number): PinLockState {
  if (correct) return EMPTY_LOCK;
  const fails = state.fails + 1;
  if (fails < FREE_ATTEMPTS) return { fails, lockedUntil: null };
  const lockMs = Math.min(BASE_LOCK_MS * 2 ** (fails - FREE_ATTEMPTS), MAX_LOCK_MS);
  return { fails, lockedUntil: nowMs + lockMs };
}

export function remainingMs(state: PinLockState, nowMs: number): number {
  return state.lockedUntil === null ? 0 : Math.max(0, state.lockedUntil - nowMs);
}

export function attemptsLeft(state: PinLockState): number {
  return Math.max(0, FREE_ATTEMPTS - state.fails);
}

function isLockState(v: unknown): v is PinLockState {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.fails === 'number' && Number.isFinite(r.fails) && r.fails >= 0 &&
    (r.lockedUntil === null || (typeof r.lockedUntil === 'number' && Number.isFinite(r.lockedUntil)))
  );
}

function storage(): chrome.storage.LocalStorageArea | null {
  return typeof chrome !== 'undefined' && chrome.storage?.local ? chrome.storage.local : null;
}

// Fail safe: missing storage or malformed data reads as "no lock" (never throws).
export async function loadPinLock(): Promise<PinLockState> {
  const area = storage();
  if (!area) return EMPTY_LOCK;
  try {
    const data = await area.get(PIN_LOCK_KEY);
    const value: unknown = data[PIN_LOCK_KEY];
    return isLockState(value) ? value : EMPTY_LOCK;
  } catch {
    return EMPTY_LOCK;
  }
}

export async function savePinLock(state: PinLockState): Promise<void> {
  const area = storage();
  if (!area) return;
  try {
    await area.set({ [PIN_LOCK_KEY]: state });
  } catch {
    // Persisting is best-effort; the in-memory state still gates this session.
  }
}

export async function clearPinLock(): Promise<void> {
  await savePinLock(EMPTY_LOCK);
}
