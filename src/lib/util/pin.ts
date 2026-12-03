// Settings-lock PIN hashing (PRD §6.8, TRD §10). We store a slow, salted hash,
// never the PIN. A 4-6 digit PIN is brute-forceable offline regardless of the
// hash, so PBKDF2 only raises the cost per guess; the lockout in pin-lock.ts
// limits online guessing.
// Format: "pbkdf2-sha256$<iterations>$<saltHex>$<hashHex>".
// Legacy format (still verifiable): "<saltHex>:<hashHex>" = SHA-256(salt:pin).

export const PBKDF2_ITERATIONS = 600_000; // OWASP 2023 for PBKDF2-HMAC-SHA256
const MIN_ITERATIONS = 100_000;
const MAX_ITERATIONS = 5_000_000; // a tampered huge value must not hang the UI
const SALT_BYTES = 16;
const HASH_BYTES = 32;
const PREFIX = 'pbkdf2-sha256';

interface ParsedHash {
  readonly iterations: number;
  readonly salt: Uint8Array<ArrayBuffer>;
  readonly hash: Uint8Array;
}

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

// Compare without early exit so timing doesn't reveal the matching prefix.
function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

async function pbkdf2(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    HASH_BYTES * 8,
  );
  return new Uint8Array(bits);
}

function parsePbkdf2(stored: string): ParsedHash | null {
  const [prefix, iterStr, saltHex, hashHex, ...rest] = stored.split('$');
  if (prefix !== PREFIX || rest.length > 0 || !iterStr || !/^\d+$/.test(iterStr)) return null;
  const iterations = Number(iterStr);
  if (!Number.isSafeInteger(iterations) || iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) return null;
  const salt = fromHex(saltHex ?? '');
  const hash = fromHex(hashHex ?? '');
  if (!salt || !hash || salt.length !== SALT_BYTES || hash.length !== HASH_BYTES) return null;
  return { iterations, salt, hash };
}

async function verifyLegacy(pin: string, stored: string): Promise<boolean> {
  const [saltHex, hashHex, ...rest] = stored.split(':');
  if (!saltHex || !hashHex || rest.length > 0) return false;
  const expected = fromHex(hashHex);
  if (!expected) return false;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${saltHex}:${pin}`));
  return constantTimeEqual(new Uint8Array(digest), expected);
}

// `iterations` is overridable only so tests run fast; production uses the default.
export async function hashPin(pin: string, iterations: number = PBKDF2_ITERATIONS): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await pbkdf2(pin, salt, iterations);
  return `${PREFIX}$${iterations}$${toHex(salt)}$${toHex(hash)}`;
}

export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  if (!stored.startsWith(`${PREFIX}$`)) return verifyLegacy(pin, stored);
  const parsed = parsePbkdf2(stored);
  if (!parsed) return false;
  return constantTimeEqual(await pbkdf2(pin, parsed.salt, parsed.iterations), parsed.hash);
}

// True for legacy hashes and for PBKDF2 hashes below the current cost.
export function needsRehash(stored: string): boolean {
  if (!stored.startsWith(`${PREFIX}$`)) return true;
  const parsed = parsePbkdf2(stored);
  return parsed !== null && parsed.iterations < PBKDF2_ITERATIONS;
}
