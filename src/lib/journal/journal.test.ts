import { describe, expect, it } from 'vitest';
import type { ChapterMastery, ConceptState } from '@/types/mastery';
import { recordGraded } from '@/lib/bank/bank';
import type { AssessmentQuestion } from '@/types/session';
import { buildJournal, journalText } from './journal';

const st = (scores: number[]): ConceptState => ({ attempts: scores.map((score) => ({ at: '2026-01-01', score })), step: 0, dueAt: null });
const ch = (key: string, updatedAt: string, states: Record<string, ConceptState>): ChapterMastery => ({
  key, title: key.toUpperCase(), updatedAt, states,
  concepts: [
    { id: 'c1', name: `${key}-one`, kind: 'fact', front: 'f', back: 'b' },
    { id: 'c2', name: `${key}-two`, kind: 'idea', front: 'f', back: 'b' },
  ],
});
const q = (t: string): AssessmentQuestion => ({ id: 'x', kind: 'text', question: t, choices: [], correctIndex: -1, rubric: '' });

describe('buildJournal', () => {
  const chapters = [
    ch('water', '2026-02-01', { c1: st([0, 0.2]), c2: st([1, 1, 1]) }),
    ch('plants', '2026-03-01', { c1: st([0.1, 0.3]) }),
    ch('current', '2026-04-01', { c1: st([0, 0]) }),
  ];

  it('excludes the current chapter and orders by recency', () => {
    const j = buildJournal(chapters, {}, 'current');
    expect(j.struggles.map((s) => s.concept)).toEqual(['plants-one', 'water-one']);
    expect(j.strengths).toEqual([{ concept: 'water-two', chapter: 'WATER' }]);
    expect(j.chaptersStudied).toBe(3);
  });

  it('reports a common slip only with enough evidence', () => {
    const items = (n: number) => Array.from({ length: n }, (_, i) => ({
      question: q(`q${i}`), answer: { questionId: 'x', choiceIndex: null, text: '' }, score: 0, feedback: '', errorKind: 'careless' as const,
    }));
    expect(buildJournal([], { a: recordGraded([], items(2), 'quiz', new Date()) }, null).commonSlip).toBeNull();
    expect(buildJournal([], { a: recordGraded([], items(3), 'quiz', new Date()) }, null).commonSlip).toBe('careless');
  });
});

describe('journalText', () => {
  it('is empty when there is nothing to say', () => {
    expect(journalText(buildJournal([], {}, null))).toBe('');
  });
  it('lists struggles, strengths and habits', () => {
    const text = journalText({ struggles: [{ concept: 'X', chapter: 'Y' }], strengths: [], commonSlip: 'forgot', chaptersStudied: 1 });
    expect(text).toContain('Found hard in earlier chapters: X (Y).');
    expect(text).toContain('forget facts');
  });
});
