import { describe, expect, it } from 'vitest';
import { detectProvider } from './key-detect';

describe('detectProvider', () => {
  it('recognises each provider by its key prefix', () => {
    expect(detectProvider('sk-ant-api03-abcdefghijklmnopqrstuvwxyz')).toBe('anthropic');
    expect(detectProvider('sk-or-v1-0123456789abcdef0123456789')).toBe('openrouter');
    expect(detectProvider('AIzaSyA1234567890abcdefghijklmnopqrstu')).toBe('gemini');
    expect(detectProvider('sk-proj-abcdefghijklmnopqrstuvwxyz012345')).toBe('openai');
    expect(detectProvider('  sk-abcdefghijklmnopqrstuvwxyz012345 \n')).toBe('openai');
  });
  it('returns null for anything else', () => {
    expect(detectProvider('')).toBeNull();
    expect(detectProvider('hello world')).toBeNull();
    expect(detectProvider('sk-short')).toBeNull();
  });
});
