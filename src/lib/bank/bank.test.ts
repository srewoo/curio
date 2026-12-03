import { describe, expect, it } from 'vitest';
import type { AssessmentQuestion, GradedItem } from '@/types/session';
import { addQuestions, BANK_LIMITS, practiceSet, questionId, recordGraded, type BankEntry } from './bank';
import { bankStats } from './stats';

const t0 = new Date('2026-03-01T10:00:00Z');
const day = (n: number): Date => new Date(t0.getTime() + n * 86_400_000);
const q = (text: string, conceptId?: string): AssessmentQuestion => ({
  id: 'x', kind: 'text', question: text, choices: [], correctIndex: -1, rubric: 'r', conceptId,
});
const graded = (question: AssessmentQuestion, score: number, errorKind?: GradedItem['errorKind']): GradedItem => ({
  question, answer: { questionId: question.id, choiceIndex: null, text: 'a' }, score, feedback: '', errorKind,
});

describe('questionId', () => {
  it('is stable across case and whitespace', () => {
    expect(questionId('What is  Evaporation?')).toBe(questionId('what is evaporation?'));
    expect(questionId('a')).not.toBe(questionId('b'));
  });
});

describe('addQuestions / recordGraded', () => {
  it('de-duplicates the same question', () => {
    const once = addQuestions([], [q('Why does it rain?')], 'quiz', t0);
    const twice = addQuestions(once, [q('why does it  rain?')], 'worksheet', day(1));
    expect(twice).toHaveLength(1);
    expect(twice[0]!.source).toBe('quiz');
  });

  it('appends attempts and caps them', () => {
    let bank: BankEntry[] = [];
    for (let i = 0; i < BANK_LIMITS.maxAttempts + 3; i++) bank = recordGraded(bank, [graded(q('Q1'), i % 2)], 'quiz', day(i));
    expect(bank[0]!.attempts).toHaveLength(BANK_LIMITS.maxAttempts);
  });

  it('keeps missed and untried questions when over the cap', () => {
    let bank = recordGraded([], [graded(q('missed'), 0)], 'quiz', t0);
    const many = Array.from({ length: BANK_LIMITS.maxPerChapter + 5 }, (_, i) => graded(q(`right ${i}`), 1));
    bank = recordGraded(bank, many, 'quiz', day(1));
    expect(bank).toHaveLength(BANK_LIMITS.maxPerChapter);
    expect(bank.some((e) => e.question.question === 'missed')).toBe(true);
  });
});

describe('practiceSet', () => {
  it('orders missed (most-missed first), then untried, then right', () => {
    let bank = recordGraded([], [graded(q('right'), 1), graded(q('once'), 0), graded(q('twice'), 0)], 'quiz', t0);
    bank = recordGraded(bank, [graded(q('twice'), 0.2)], 'quiz', day(1));
    bank = addQuestions(bank, [q('new')], 'worksheet', day(2));
    expect(practiceSet(bank, 4).map((x) => x.question)).toEqual(['twice', 'once', 'new', 'right']);
    expect(practiceSet(bank, 2).map((x) => x.id)).toEqual(['p0', 'p1']);
  });
});

describe('bankStats', () => {
  it('summarises accuracy, misses, error kinds and concepts', () => {
    let bank = recordGraded([], [graded(q('A', 'c1'), 1), graded(q('B', 'c1'), 0, 'forgot'), graded(q('C'), 0.5, 'careless')], 'quiz', t0);
    bank = addQuestions(bank, [q('D')], 'worksheet', t0);
    const s = bankStats(bank);
    expect(s.total).toBe(4);
    expect(s.attempted).toBe(3);
    expect(s.accuracy).toBeCloseTo(0.5);
    expect(s.missedNow).toBe(2);
    expect(s.errorKinds).toEqual({ forgot: 1, careless: 1 });
    expect(s.byConcept.c1).toEqual({ tries: 2, accuracy: 0.5 });
    expect(s.mostMissed.map((m) => m.question).sort()).toEqual(['B', 'C']);
  });

  it('handles an empty bank', () => {
    expect(bankStats([]).accuracy).toBeNull();
  });
});
