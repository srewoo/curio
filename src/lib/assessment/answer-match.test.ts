import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BrokerResponse } from '@/types/messages';

const callBroker = vi.fn<(req: unknown) => Promise<BrokerResponse>>();
vi.mock('@/lib/llm/client', () => ({ callBroker: (req: unknown) => callBroker(req) }));

const { checkShortAnswer, editDistance, localMatch, normalizeAnswer, parseNumber } = await import('./answer-match');
const ok = (text: string): BrokerResponse => ({ ok: true, text, usage: { inputTokens: 1, outputTokens: 1 } });

describe('normalizeAnswer / parseNumber / editDistance', () => {
  it('drops case, punctuation and articles', () => {
    expect(normalizeAnswer('  The Sun! ')).toBe('sun');
  });
  it.each([
    ['1/2', 0.5],
    ['0.5', 0.5],
    ['2 1/2', 2.5],
    ['50%', 0.5],
    ['1,000', 1000],
    ['abc', null],
    ['1/0', null],
  ] as const)('parseNumber(%j) = %s', (t, n) => {
    expect(parseNumber(t)).toBe(n);
  });
  it('computes edit distance', () => {
    expect(editDistance('kitten', 'sitting')).toBe(3);
  });
});

describe('localMatch', () => {
  it.each([
    ['evaporation', 'Evaporation'],
    ['the water cycle', 'water cycle'],
    ['½', '0.5'],
    ['1/2', '2/4'],
    ['clouds', 'cloud'],
    ['evaporaton', 'evaporation'],
    ['photosynthesys', 'photosynthesis'],
  ])('accepts %j for %j', (s, e) => {
    expect(localMatch(s, e)).toBe(true);
  });

  it.each([
    ['car', 'cat'],
    ['3', '4'],
    ['condensation', 'evaporation'],
    ['', 'water'],
    ['5', 'five hundred'],
  ])('rejects %j for %j', (s, e) => {
    expect(localMatch(s, e)).toBe(false);
  });
});

describe('checkShortAnswer', () => {
  beforeEach(() => callBroker.mockReset());

  it('never calls the model when the local match succeeds', async () => {
    await expect(checkShortAnswer('anthropic', 'm', 'q', 'cloud', 'Clouds')).resolves.toBe(true);
    expect(callBroker).not.toHaveBeenCalled();
  });

  it('falls back to a meaning check', async () => {
    callBroker.mockResolvedValue(ok('{"correct": true}'));
    await expect(checkShortAnswer('anthropic', 'm', 'What is H2O?', 'water', 'H2O')).resolves.toBe(true);
    callBroker.mockResolvedValue(ok('{"correct": false}'));
    await expect(checkShortAnswer('anthropic', 'm', 'q', 'water', 'fire')).resolves.toBe(false);
  });

  it('returns null (unscored) when the model is unreachable', async () => {
    callBroker.mockResolvedValue({ ok: false, error: { code: 'network', message: 'x' } });
    await expect(checkShortAnswer('anthropic', 'm', 'q', 'water', 'H2O')).resolves.toBeNull();
  });

  it('blank is wrong without a model call', async () => {
    await expect(checkShortAnswer('anthropic', 'm', 'q', 'water', '  ')).resolves.toBe(false);
    expect(callBroker).not.toHaveBeenCalled();
  });
});
