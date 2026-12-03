import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BrokerResponse } from '@/types/messages';

const callBroker = vi.fn<(req: unknown) => Promise<BrokerResponse>>();
vi.mock('@/lib/llm/client', () => ({ callBroker: (req: unknown) => callBroker(req) }));

const { parseVerdict, reviewDraft } = await import('./second-pass');

const ok = (text: string): BrokerResponse => ({ ok: true, text, usage: { inputTokens: 1, outputTokens: 1 } });

describe('parseVerdict', () => {
  it.each([
    ['SAFE', 'safe'],
    [' safe.\n', 'safe'],
    ['"SAFE"', 'safe'],
    ['UNSAFE', 'unsafe'],
    ['unsafe', 'unsafe'],
    ['SAFE? No — UNSAFE', 'unsafe'],
    ['', 'unavailable'],
    ['I cannot judge this', 'unavailable'],
    ['Probably safe', 'unavailable'],
  ] as const)('%j -> %s', (text, expected) => {
    expect(parseVerdict(text)).toBe(expected);
  });
});

describe('reviewDraft', () => {
  beforeEach(() => callBroker.mockReset());

  it('returns safe only on an explicit SAFE verdict', async () => {
    callBroker.mockResolvedValue(ok('SAFE'));
    await expect(reviewDraft('anthropic', 'draft')).resolves.toBe('safe');
  });

  it('returns unsafe on UNSAFE', async () => {
    callBroker.mockResolvedValue(ok('UNSAFE'));
    await expect(reviewDraft('anthropic', 'draft')).resolves.toBe('unsafe');
  });

  it('fails closed when the review call errors', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    callBroker.mockResolvedValue({ ok: false, error: { code: 'rate_limited', message: 'slow down' } });
    await expect(reviewDraft('anthropic', 'draft')).resolves.toBe('unavailable');
  });

  it('fails closed on an empty verdict', async () => {
    callBroker.mockResolvedValue(ok(''));
    await expect(reviewDraft('anthropic', 'draft')).resolves.toBe('unavailable');
  });
});
