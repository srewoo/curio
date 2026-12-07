import { describe, expect, it } from 'vitest';
import { advanceHint, CLOSED, hintInstruction, hintOnly, lastHint, revealsSolution, settleHint } from './hint-gate';

describe('advanceHint', () => {
  it('opens a locked problem on a new problem request', () => {
    expect(advanceHint(CLOSED, 'Solve 2x + 3 = 11')).toEqual({ problemOpen: true, tries: 0, revealAllowed: false });
    expect(advanceHint(CLOSED, 'Can you do exercise 4.2?').problemOpen).toBe(true);
  });

  it('refuses an answer request before any try', () => {
    const open = advanceHint(CLOSED, 'Solve 2x + 3 = 11');
    expect(advanceHint(open, 'Please show me the full worked answer now.').revealAllowed).toBe(false);
    expect(advanceHint(open, 'just tell me the answer').revealAllowed).toBe(false);
  });

  it('allows an answer request after one try', () => {
    const open = advanceHint(CLOSED, 'Solve 2x + 3 = 11');
    const one = advanceHint(open, 'is it x = 5?');
    expect(one).toEqual({ problemOpen: true, tries: 1, revealAllowed: false });
    expect(advanceHint(one, 'I give up, show me the full answer').revealAllowed).toBe(true);
  });

  it('unlocks the solution after two tries without asking', () => {
    let s = advanceHint(CLOSED, 'Calculate 3/4 + 1/8');
    s = advanceHint(s, '4/12');
    s = advanceHint(s, 'umm 7/8?');
    expect(s).toEqual({ problemOpen: true, tries: 2, revealAllowed: true });
  });

  it('does not count a concept question as a try', () => {
    const open = advanceHint(CLOSED, 'Solve 2x + 3 = 11');
    expect(advanceHint(open, 'What is a variable?').tries).toBe(0);
  });

  it('stays closed for ordinary questions', () => {
    expect(advanceHint(CLOSED, 'What is photosynthesis?')).toEqual(CLOSED);
    expect(advanceHint(undefined, 'Tell me about rivers')).toEqual(CLOSED);
  });
});

describe('settleHint / lastHint', () => {
  it('closes the problem once the solution was allowed', () => {
    expect(settleHint({ problemOpen: true, tries: 2, revealAllowed: true })).toEqual(CLOSED);
    const locked = { problemOpen: true, tries: 1, revealAllowed: false };
    expect(settleHint(locked)).toBe(locked);
  });
  it('reads the state from the latest tutor turn', () => {
    const h = { problemOpen: true, tries: 1, revealAllowed: false };
    expect(lastHint([{ role: 'tutor', hint: h }, { role: 'user' }])).toBe(h);
    expect(lastHint([{ role: 'user' }])).toEqual(CLOSED);
    expect(lastHint([{ role: 'tutor' }])).toEqual(CLOSED);
  });
});

describe('hintInstruction', () => {
  it('forbids the answer while locked and permits it once unlocked', () => {
    expect(hintInstruction({ problemOpen: true, tries: 0, revealAllowed: false })).toMatch(/Do NOT give the final answer/);
    expect(hintInstruction({ problemOpen: true, tries: 2, revealAllowed: true })).toMatch(/may now give/);
    expect(hintInstruction(CLOSED)).toBe('');
  });
});

const FULL = [
  'We need to find $x$.',
  '',
  '1. Subtract 3 from both sides: $2x = 8$',
  '2. Divide both sides by 2.',
  '3. So $x = 4$.',
  '',
  '**x = 4**',
].join('\n');

describe('revealsSolution', () => {
  it('catches a full worked solution with a bold result', () => {
    expect(revealsSolution(FULL)).toBe(true);
  });
  it('catches an explicit final-answer phrase', () => {
    expect(revealsSolution('Good effort! The answer is 4.')).toBe(true);
  });
  it('catches a single finished calculation (seen live: answer leaked after one try)', () => {
    expect(revealsSolution('Great try! If you divide 12 litres by 3 litres per hour, you get:\n\n12 ÷ 3 = 4\n\nSo, it will actually take 4 hours')).toBe(true);
    expect(revealsSolution('Check this: $12 \\div 3 = 4$')).toBe(true);
    expect(revealsSolution('So it will take 4 hours.')).toBe(true);
  });

  it('lets an open calculation hint through', () => {
    expect(revealsSolution('Try it: what is 12 ÷ 3 = ? Think about how many 3s fit into 12.')).toBe(false);
    expect(revealsSolution('Close! 5 hours would mean 15 litres. How many litres are in the puddle?')).toBe(false);
  });

  it('lets a hint through', () => {
    expect(revealsSolution('We need to find $x$. **Hint:** what could you do to both sides to get rid of the +3?')).toBe(false);
  });
});

describe('hintOnly', () => {
  it('drops a paragraph with a finished calculation', () => {
    const out = hintOnly('Great try! Let us check.\n\n12 ÷ 3 = 4\n\nSo it will take 4 hours.');
    expect(out).toContain('Great try!');
    expect(out).not.toContain('= 4');
  });

  it('keeps the opening and drops the worked steps', () => {
    const out = hintOnly(FULL);
    expect(out).toContain('We need to find');
    expect(out).not.toContain('x = 4');
    expect(out).toMatch(/Have a go/);
  });
});
