import { describe, expect, it } from 'vitest';
import { hashPin, needsRehash, PBKDF2_ITERATIONS, verifyPin } from './pin';

const FAST = 100_000;

async function legacyHash(pin: string): Promise<string> {
  const saltHex = 'aabbccddeeff00112233445566778899';
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${saltHex}:${pin}`));
  return `${saltHex}:${[...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

describe('pin hashing', () => {
  it('round-trips and uses the documented format', async () => {
    const h = await hashPin('2468', FAST);
    expect(h).toMatch(/^pbkdf2-sha256\$100000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    expect(await verifyPin('2468', h)).toBe(true);
  });

  it('rejects a wrong PIN', async () => {
    expect(await verifyPin('1111', await hashPin('2468', FAST))).toBe(false);
  });

  it('uses distinct salts per hash', async () => {
    expect(await hashPin('2468', FAST)).not.toBe(await hashPin('2468', FAST));
  });

  it('defaults to 600k iterations', async () => {
    expect(PBKDF2_ITERATIONS).toBe(600_000);
    expect((await hashPin('1234')).split('$')[1]).toBe('600000');
  });

  it('verifies legacy hashes and flags them for rehash', async () => {
    const legacy = await legacyHash('2468');
    expect(await verifyPin('2468', legacy)).toBe(true);
    expect(await verifyPin('1111', legacy)).toBe(false);
    expect(needsRehash(legacy)).toBe(true);
  });

  it('needsRehash is true below current cost, false at current cost', async () => {
    expect(needsRehash(await hashPin('2468', FAST))).toBe(true);
    expect(needsRehash(await hashPin('2468'))).toBe(false);
  });

  it('rejects tampered iteration counts and malformed input', async () => {
    const [p, , salt, hash] = (await hashPin('2468', FAST)).split('$');
    for (const it of ['99999', '5000001', '1e9', '-1', 'abc', '']) {
      expect(await verifyPin('2468', [p, it, salt, hash].join('$'))).toBe(false);
    }
    expect(await verifyPin('2468', `${p}$${FAST}$${salt}`)).toBe(false);
    expect(await verifyPin('2468', `${p}$${FAST}$${salt}$${hash}$x`)).toBe(false);
    expect(await verifyPin('2468', '')).toBe(false);
    expect(await verifyPin('2468', 'garbage')).toBe(false);
  });
});
