import { describe, expect, it } from 'vitest';
import type { Concept } from '@/types/mastery';
import { toDrafts } from './helper';

const concepts: Concept[] = [{ id: 'c1', name: 'Evaporation', kind: 'idea', front: '', back: '' }];

describe('toDrafts', () => {
  it('keeps well-formed questions with their usual mistake and known concept', () => {
    const drafts = toDrafts(
      [
        { kind: 'mcq', question: 'Why do puddles dry up?', choices: ['Sun heats the water', 'The ground drinks it all', 'Wind blows it away', 'Cold'], correctIndex: 0, commonMistake: 'Thinking the ground soaks it all up', concept: 'c1' },
        { kind: 'text', question: 'Explain condensation.', rubric: 'vapour cools; droplets form', commonMistake: 'Mixing it up with evaporation', concept: 'zzz' },
      ],
      concepts,
    );
    expect(drafts).toHaveLength(2);
    expect(drafts[0]).toMatchObject({ question: { kind: 'mcq', conceptId: 'c1', rubric: '' }, commonMistake: 'Thinking the ground soaks it all up' });
    expect(drafts[1]!.question).toMatchObject({ kind: 'text', choices: [], correctIndex: -1, conceptId: undefined });
  });

  it('drops malformed items and non-arrays', () => {
    expect(toDrafts([{ kind: 'mcq', question: 'Bad index?', choices: ['a', 'b'], correctIndex: 5 }, { kind: 'text', question: 'No rubric?' }], concepts)).toEqual([]);
    expect(toDrafts({ not: 'an array' }, concepts)).toEqual([]);
  });
});
