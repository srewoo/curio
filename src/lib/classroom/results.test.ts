import { describe, expect, it } from 'vitest';
import type { GradedItem } from '@/types/session';
import { buildPack } from './pack';
import { buildResults, classSummary, nicknameError, packIdOf, parseResults, resultsFileName, type StudentResults } from './results';

const now = new Date('2026-12-07T10:00:00Z');
const pack = buildPack(
  'The Water Cycle',
  [
    { kind: 'mcq', question: 'What makes water evaporate?', choices: ['Heat', 'Cold'], correctIndex: 0, rubric: '' },
    { kind: 'text', question: 'Explain condensation.', choices: [], correctIndex: -1, rubric: 'cooling vapour' },
  ],
  [],
  '',
  now,
);

const graded = (s1: number, s2: number): GradedItem[] => [
  { question: { id: 'tp1', kind: 'mcq', question: 'What makes water evaporate?', choices: ['Heat', 'Cold'], correctIndex: 0, rubric: '' }, answer: { questionId: 'tp1', choiceIndex: 0, text: '' }, score: s1, feedback: '' },
  { question: { id: 'tp2', kind: 'text', question: 'Explain condensation.', choices: [], correctIndex: -1, rubric: '' }, answer: { questionId: 'tp2', choiceIndex: null, text: 'SECRET ANSWER' }, score: s2, feedback: '', errorKind: 'mixed-up' },
];

const resultsFor = (name: string, s1: number, s2: number, at = now): StudentResults => buildResults(pack, name, graded(s1, s2), at);

describe('student results files', () => {
  it('carry scores and miss reasons but never the answer text', () => {
    const r = resultsFor('Asha', 1, 0);
    const json = JSON.stringify(r);
    expect(json).not.toContain('SECRET ANSWER');
    expect(r.items).toEqual([
      { index: 0, question: 'What makes water evaporate?', score: 1 },
      { index: 1, question: 'Explain condensation.', score: 0, errorKind: 'mixed-up' },
    ]);
    expect(parseResults(json)).toEqual(r);
  });

  it('only accept nicknames (no emails, numbers or symbols)', () => {
    expect(nicknameError('Asha')).toBeNull();
    expect(nicknameError("Zoë O'Neil-Ray")).toBeNull();
    expect(nicknameError('अनु')).toBeNull();
    expect(nicknameError('asha@school.org')).not.toBeNull();
    expect(nicknameError('Sam 07700900123')).not.toBeNull();
    expect(nicknameError('  ')).not.toBeNull();
    expect(parseResults(JSON.stringify({ ...resultsFor('Asha', 1, 1), nickname: 'a@b.c' }))).toBeNull();
  });

  it('reject damaged or unknown files', () => {
    expect(parseResults('{}')).toBeNull();
    expect(parseResults('nope')).toBeNull();
    expect(parseResults(JSON.stringify({ ...resultsFor('Asha', 1, 1), extra: 1 }))).toBeNull();
  });

  it('name files safely', () => {
    expect(resultsFileName('Asha K', 'The Water Cycle')).toBe('asha-k-the-water-cycle.curio-results.json');
  });
});

describe('classSummary', () => {
  it('ranks students weakest first and questions hardest first', () => {
    const s = classSummary([resultsFor('Asha', 1, 1), resultsFor('Ben', 1, 0), resultsFor('Cy', 0, 0)])!;
    expect(s.students.map((x) => [x.nickname, x.percent, x.status])).toEqual([
      ['Cy', 0, 'needs-help'],
      ['Ben', 50, 'getting-there'],
      ['Asha', 100, 'strong'],
    ]);
    expect(s.questions[0]).toMatchObject({ index: 1, percentRight: 33, missedBy: ['Ben', 'Cy'], commonError: 'mixed-up' });
  });

  it('keeps each student’s latest attempt and skips other packs', () => {
    const later = new Date('2026-12-08T10:00:00Z');
    const other = { ...resultsFor('Dee', 1, 1), packId: 'bother' };
    const s = classSummary([resultsFor('Ben', 0, 0), resultsFor('ben', 1, 1, later), other])!;
    expect(s.students).toHaveLength(1);
    expect(s.students[0]!.percent).toBe(100);
    expect(s.skipped).toBe(1);
    expect(packIdOf(pack)).toMatch(/^b/);
  });

  it('is null with no files', () => {
    expect(classSummary([])).toBeNull();
  });
});

import { classSummaryHtml } from './summary-html';

describe('classSummaryHtml', () => {
  it('escapes nicknames and question text', () => {
    const r = resultsFor('Asha', 1, 0);
    const evil = { ...r, items: r.items.map((i) => ({ ...i, question: '<img src=x onerror=alert(1)>' })) };
    const html = classSummaryHtml(classSummary([evil])!, now);
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img');
  });
});
