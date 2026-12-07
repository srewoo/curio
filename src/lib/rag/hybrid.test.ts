import { describe, expect, it } from 'vitest';
import type { Chunk } from '@/types/session';
import { contentTokens, lexicalHits, mergeHits } from './hybrid';

const chunk = (id: string, text: string): Chunk => ({ id, page: 1, text, embedding: new Float32Array(2) });
const chunks = [
  chunk('a', 'सूरज की गर्मी से पानी भाप बनता है। इसे वाष्पीकरण कहते हैं।'),
  chunk('b', 'भाप ठंडी होकर बूंदों में बदल जाती है। इसे संघनन कहते हैं।'),
  chunk('c', 'Condensation forms clouds.'),
];

describe('hybrid lexical rescue', () => {
  it('keeps content words and drops function words', () => {
    expect(contentTokens('संघनन क्या होता है?')).toEqual(['संघनन']);
    expect(contentTokens('What is condensation?')).toEqual(['condensation']);
  });
  it('finds the passage that contains a rare term the embedder missed', () => {
    expect(lexicalHits('संघनन क्या होता है?', chunks).map((c) => c.id)).toEqual(['b']);
    expect(lexicalHits('what is CONDENSATION', chunks).map((c) => c.id)).toEqual(['c']);
  });
  it('finds nothing for off-chapter questions made of other words', () => {
    expect(lexicalHits('भारत की राजधानी क्या है?', chunks)).toEqual([]);
    expect(lexicalHits('who won the world cup', chunks)).toEqual([]);
  });
  it('puts lexical hits first without duplicates', () => {
    const neural = [{ chunk: chunks[0]!, score: 0.3 }, { chunk: chunks[1]!, score: 0.12 }];
    expect(mergeHits(neural, [chunks[1]!], 5).map((r) => r.chunk.id)).toEqual(['b', 'a']);
    expect(mergeHits(neural, [chunks[2]!], 2).map((r) => [r.chunk.id, r.score])).toEqual([['c', 0], ['a', 0.3]]);
  });
});
