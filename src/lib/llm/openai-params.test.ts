import { describe, expect, it } from 'vitest';
import { chatParams, isReasoningModel, REASONING_HEADROOM_TOKENS, responsesParams } from './openai-params';

describe('isReasoningModel', () => {
  it.each(['o1', 'o1-2024-12-17', 'o3', 'o4-mini', 'gpt-5', 'gpt-5-mini', 'gpt-5-nano-2025-08-07'])('%s is reasoning', (m) => {
    expect(isReasoningModel(m)).toBe(true);
  });
  it.each(['gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'chatgpt-4o-latest', 'gpt-5-chat-latest'])('%s is classic', (m) => {
    expect(isReasoningModel(m)).toBe(false);
  });
});

describe('chatParams', () => {
  it('reasoning: no temperature, max_completion_tokens with headroom, low effort', () => {
    expect(chatParams('o3', 300, 0.3)).toEqual({ max_completion_tokens: 300 + REASONING_HEADROOM_TOKENS, reasoning_effort: 'low' });
  });
  it('classic: temperature kept, no max_tokens', () => {
    const p = chatParams('gpt-4o', 300, 0.3);
    expect(p).toEqual({ max_completion_tokens: 300, temperature: 0.3 });
    expect('max_tokens' in p).toBe(false);
  });
  it('classic without a temperature omits it', () => {
    expect(chatParams('gpt-4.1', 10, undefined)).toEqual({ max_completion_tokens: 10 });
  });
});

describe('responsesParams', () => {
  it('uses reasoning.effort for reasoning models only', () => {
    expect(responsesParams('gpt-5', 700)).toEqual({ max_output_tokens: 700 + REASONING_HEADROOM_TOKENS, reasoning: { effort: 'low' } });
    expect(responsesParams('gpt-4o', 700)).toEqual({ max_output_tokens: 700 });
  });
});
