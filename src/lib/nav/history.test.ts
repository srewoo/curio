import { describe, expect, it } from 'vitest';
import { canGoBack, HOME, isReachable, popBack, record, showsNav } from './history';

describe('record', () => {
  it('pushes the screen being left', () => {
    expect(record([], 'upload', 'chat')).toEqual(['upload']);
    expect(record(['upload'], 'chat', 'study')).toEqual(['upload', 'chat']);
  });
  it('skips setup, imports, quizzes, the chapter picker and no-op changes', () => {
    for (const from of ['loading', 'onboarding', 'ingesting', 'assessment', 'chapters'] as const) {
      expect(record(['upload'], from, 'chat')).toEqual(['upload']);
    }
    expect(record(['upload'], 'chat', 'chat')).toEqual(['upload']);
  });
  it('does not stack duplicates and stays bounded', () => {
    expect(record(['upload', 'chat'], 'chat', 'study')).toEqual(['upload', 'chat']);
    let st: ReturnType<typeof record> = [];
    for (let i = 0; i < 30; i++) st = record(st, i % 2 ? 'chat' : 'study', i % 2 ? 'study' : 'chat');
    expect(st.length).toBeLessThanOrEqual(20);
  });
});

describe('popBack', () => {
  it('returns to the previous screen', () => {
    expect(popBack(['upload', 'chat'], 'study', true)).toEqual({ target: 'chat', rest: ['upload'] });
  });
  it('skips chapter screens once the chapter is gone', () => {
    expect(popBack(['upload', 'chat', 'study'], 'dashboard', false)).toEqual({ target: 'upload', rest: [] });
  });
  it('skips the current screen and falls back to Home', () => {
    expect(popBack(['dashboard'], 'dashboard', true)).toEqual({ target: HOME, rest: [] });
    expect(popBack([], 'settings', true).target).toBe(HOME);
  });
});

describe('helpers', () => {
  it('canGoBack is false only at Home with nowhere to return', () => {
    expect(canGoBack([], HOME, false)).toBe(false);
    expect(canGoBack([], 'dashboard', false)).toBe(true);
    expect(canGoBack(['chat'], HOME, true)).toBe(true);
    expect(canGoBack(['chat'], HOME, false)).toBe(false);
  });
  it('hides nav during setup and imports', () => {
    expect(['loading', 'onboarding', 'ingesting'].map((s) => showsNav(s as never))).toEqual([false, false, false]);
    expect(showsNav('chat')).toBe(true);
  });
  it('isReachable respects the chapter requirement', () => {
    expect(isReachable('results', false)).toBe(false);
    expect(isReachable('dashboard', false)).toBe(true);
  });
});
