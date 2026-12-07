import { describe, expect, it } from 'vitest';
import type { AssessmentQuestion } from '@/types/session';
import type { Concept } from '@/types/mastery';
import { buildPack, packFileName, packQuestions, packText, parsePack, PACK_LIMITS, samePackChapter } from './pack';

const concepts: Concept[] = [{ id: 'k1', name: 'Evaporation', kind: 'idea', front: 'f', back: 'b' }];
const mcq: Omit<AssessmentQuestion, 'id'> = { kind: 'mcq', question: 'What makes water evaporate?', choices: ['Heat', 'Cold', 'Salt', 'Wind only'], correctIndex: 0, rubric: '', conceptId: 'k1' };
const text: Omit<AssessmentQuestion, 'id'> = { kind: 'text', question: 'Explain condensation.', choices: [], correctIndex: -1, rubric: 'vapour cools into droplets' };
const now = new Date('2026-12-07T10:00:00Z');

describe('teacher packs', () => {
  it('round-trips through JSON and maps concepts by name on another device', () => {
    const pack = buildPack('The Water Cycle', [mcq, text], concepts, '  Do these before Friday  ', now);
    expect(pack.note).toBe('Do these before Friday');
    const parsed = parsePack(JSON.stringify(pack));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const theirConcepts: Concept[] = [{ id: 'zz', name: 'evaporation', kind: 'idea', front: '', back: '' }];
    const qs = packQuestions(parsed.pack, theirConcepts);
    expect(qs.map((q) => q.conceptId)).toEqual(['zz', undefined]);
    expect(qs[0]).toMatchObject({ id: 'tp1', kind: 'mcq', correctIndex: 0 });
  });

  it('rejects non-packs, unknown fields and inconsistent questions', () => {
    expect(parsePack('not json').ok).toBe(false);
    expect(parsePack(JSON.stringify({ hello: 1 })).ok).toBe(false);
    const pack = buildPack('Ch', [mcq], concepts, '', now);
    expect(parsePack(JSON.stringify({ ...pack, script: 'x' })).ok).toBe(false);
    const bad = { ...pack, questions: [{ ...pack.questions[0], correctIndex: 9 }] };
    expect(parsePack(JSON.stringify(bad)).ok).toBe(false);
    expect(parsePack('x'.repeat(PACK_LIMITS.maxBytes + 1)).ok).toBe(false);
  });

  it('caps the number of questions', () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ ...text, question: `Question number ${i}?` }));
    expect(buildPack('Ch', many, [], '', now).questions).toHaveLength(PACK_LIMITS.maxQuestions);
  });

  it('collects all student-visible text for moderation', () => {
    const t = packText(buildPack('Ch', [mcq], concepts, 'Hi class', now));
    expect(t).toContain('Hi class');
    expect(t).toContain('Wind only');
  });

  it('matches chapter titles loosely and builds a safe file name', () => {
    const pack = buildPack('The Water Cycle', [mcq], concepts, '', now);
    expect(samePackChapter(pack, 'the water cycle · Science Book')).toBe(true);
    expect(samePackChapter(pack, 'Fractions')).toBe(false);
    expect(packFileName('The Water Cycle: Part 1!')).toBe('the-water-cycle-part-1.curio-pack.json');
  });
});
