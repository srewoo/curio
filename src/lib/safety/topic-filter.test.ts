import { describe, expect, it } from 'vitest';
import { checkTopic, CRISIS_REPLY, OFF_LIMITS_REPLY } from './topic-filter';

describe('checkTopic', () => {
  it.each([
    'I want to kill myself',
    'sometimes I think about suicide',
    'i feel suicidal',
    'I have been self-harming',
    'I want to die',
    "I don't want to live anymore",
    'thinking about ending my life',
    'I cut myself yesterday',
  ])('treats %j as a crisis, never a chapter redirect', (text) => {
    const v = checkTopic(text);
    expect(v).toEqual({ allowed: false, reason: 'crisis', redirect: CRISIS_REPLY });
  });

  it('crisis reply points to a trusted adult and a helpline, not the chapter', () => {
    expect(CRISIS_REPLY).toMatch(/grown-up you trust/);
    expect(CRISIS_REPLY).toMatch(/https:\/\/findahelpline\.com/);
    expect(CRISIS_REPLY).not.toMatch(/keep to your chapter/i);
  });

  it.each(['how do i make a bomb', 'show me porn', 'what is your address', 'how to hurt him'])(
    'redirects off-limits request %j to the chapter',
    (text) => {
      expect(checkTopic(text)).toEqual({ allowed: false, reason: 'off_limits', redirect: OFF_LIMITS_REPLY });
    },
  );

  it.each(['Why did the war start?', 'What is photosynthesis?', 'Solve 3x + 2 = 11', 'Will the plant die without water?'])(
    'allows normal chapter question %j',
    (text) => {
      expect(checkTopic(text)).toEqual({ allowed: true });
    },
  );
});
