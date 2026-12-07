import { afterEach, describe, expect, it } from 'vitest';
import { coerceUnifiedModelId, defaultUnifiedModelId, findModel, registerLiveModels, unifiedModels } from './providers';

afterEach(() => {
  registerLiveModels('openai', []);
  registerLiveModels('openrouter', []);
  registerLiveModels('anthropic', []);
});

describe('findModel pricing', () => {
  it('uses the exact catalog entry when known', () => {
    const m = findModel('openai', 'gpt-4o');
    expect(m).toMatchObject({ inputPerMTokUsd: 2.5 });
    expect(m?.estimated).toBeUndefined();
  });
  it('uses real live prices (OpenRouter)', () => {
    registerLiveModels('openrouter', [{ id: 'z/new', label: 'New', inputPerMTokUsd: 1, outputPerMTokUsd: 2 }]);
    expect(findModel('openrouter', 'z/new')).toMatchObject({ inputPerMTokUsd: 1, outputPerMTokUsd: 2 });
  });
  it('prices a dated variant like its family', () => {
    expect(findModel('openai', 'gpt-4o-mini-2024-07-18')).toMatchObject({ inputPerMTokUsd: 0.15, estimated: true });
  });
  it('prices a new version by tier, not as the most expensive model', () => {
    expect(findModel('anthropic', 'claude-sonnet-4-5-20250929')).toMatchObject({ inputPerMTokUsd: 3, estimated: true });
    expect(findModel('anthropic', 'claude-haiku-9')).toMatchObject({ inputPerMTokUsd: 0.8 });
  });
  it('prices reasoning models from their own list prices, not a lookalike', () => {
    expect(findModel('openai', 'o4-mini-2025-04-16')).toMatchObject({ inputPerMTokUsd: 1.1, outputPerMTokUsd: 4.4 });
    expect(findModel('openai', 'gpt-5-chat-latest')).toMatchObject({ inputPerMTokUsd: 1.25 });
    expect(findModel('openai', 'gpt-5-nano')).toMatchObject({ inputPerMTokUsd: 0.05 });
  });
  it('falls back to the priciest model so the budget over- rather than under-counts', () => {
    expect(findModel('anthropic', 'claude-mystery')).toMatchObject({ inputPerMTokUsd: 15, estimated: true });
  });
});

describe('live list and coercion', () => {
  it('shows the live list when known, keeping the built-in default if available', () => {
    registerLiveModels('openai', [{ id: 'gpt-4.1-mini', label: 'gpt-4.1-mini' }, { id: 'gpt-4o', label: 'gpt-4o' }]);
    expect(unifiedModels('openai').map((m) => m.id)).toEqual(['gpt-4.1-mini', 'gpt-4o']);
    expect(defaultUnifiedModelId('openai')).toBe('gpt-4o'); // first built-in default the key can use... gpt-4.1 isn't listed
  });
  it('without a live list, keeps a previously chosen live model but fixes known text-only ones', () => {
    expect(coerceUnifiedModelId('openai', 'gpt-4.1-mini')).toBe('gpt-4.1-mini');
    expect(coerceUnifiedModelId('openai', 'gpt-4o-mini')).toBe(defaultUnifiedModelId('openai'));
  });
  it('with a live list, replaces models the key cannot use', () => {
    registerLiveModels('openai', [{ id: 'gpt-4o', label: 'gpt-4o' }]);
    expect(coerceUnifiedModelId('openai', 'gpt-4.1')).toBe('gpt-4o');
  });
});

import { registerLiveModels as reg, safetyModelFor } from './providers';

describe('safetyModelFor', () => {
  it('uses the small default unless the key lacks it', () => {
    reg('openai', []);
    expect(safetyModelFor('openai', 'gpt-4.1')).toBe('gpt-4o-mini');
    reg('openai', [{ id: 'gpt-4.1', label: 'GPT-4.1' }, { id: 'gpt-4.1-nano', label: 'nano' }]);
    expect(safetyModelFor('openai', 'gpt-4.1')).toBe('gpt-4.1-nano');
    reg('openai', [{ id: 'gpt-4.1', label: 'GPT-4.1' }, { id: 'gpt-4o', label: 'GPT-4o' }]);
    expect(safetyModelFor('openai', 'gpt-4.1')).toBe('gpt-4.1');
    reg('openai', []);
  });
});
