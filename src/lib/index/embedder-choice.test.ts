import { describe, expect, it } from 'vitest';
import { isEmbedderId, nonLatinShare, pickEmbedder } from './embedder-choice';
import { lexicalEmbed } from './fallback-embed';
import { VectorStore } from './vector-store';

const HINDI = 'जल चक्र में पानी भाप बनकर ऊपर उठता है और बादल बनाता है। फिर वर्षा होती है।';
const TAMIL = 'நீர் சுழற்சியில் நீர் ஆவியாகி மேகங்களை உருவாக்குகிறது.';
const ENGLISH = 'In the water cycle, water evaporates, forms clouds and falls as rain.';

const dot = (a: Float32Array, b: Float32Array): number => a.reduce((s, x, i) => s + x * b[i]!, 0);

describe('pickEmbedder', () => {
  it('uses the English model for English chapters in English', () => {
    expect(pickEmbedder(ENGLISH, 'en')).toBe('bge-small-en');
  });
  it('uses the multilingual model for Indic-script chapters', () => {
    expect(pickEmbedder(HINDI, 'en')).toBe('multilingual-minilm');
    expect(pickEmbedder(TAMIL, 'en')).toBe('multilingual-minilm');
  });
  it('uses the multilingual model when the child converses in another language', () => {
    expect(pickEmbedder(ENGLISH, 'hi')).toBe('multilingual-minilm');
    expect(pickEmbedder(ENGLISH, 'en-GB')).toBe('bge-small-en');
  });
  it('tolerates a few non-Latin words in an English chapter', () => {
    expect(pickEmbedder(`${ENGLISH} ${ENGLISH} ${ENGLISH} (जल)`, 'en')).toBe('bge-small-en');
  });
});

describe('nonLatinShare', () => {
  it('is 0 for text without letters and for English', () => {
    expect(nonLatinShare('123 + 4 = 127')).toBe(0);
    expect(nonLatinShare(ENGLISH)).toBe(0);
  });
  it('is high for Hindi', () => {
    expect(nonLatinShare(HINDI)).toBeGreaterThan(0.9);
  });
});

describe('isEmbedderId', () => {
  it('accepts known ids only', () => {
    expect(isEmbedderId('lexical')).toBe(true);
    expect(isEmbedderId('neural')).toBe(false);
    expect(isEmbedderId(undefined)).toBe(false);
  });
});

describe('lexicalEmbed on Indic text', () => {
  it('produces a non-zero vector (previously empty: ASCII-only tokens)', () => {
    expect(lexicalEmbed(HINDI).some((x) => x !== 0)).toBe(true);
  });
  it('matches a Hindi question to the Hindi passage that answers it', () => {
    const rain = lexicalEmbed('वर्षा कैसे होती है');
    const passage = lexicalEmbed(HINDI);
    const unrelated = lexicalEmbed('भिन्न में अंश और हर होते हैं।');
    expect(dot(rain, passage)).toBeGreaterThan(dot(rain, unrelated));
  });
});

describe('VectorStore.reembed', () => {
  it('switches embedding space and keeps chunk order', () => {
    const store = new VectorStore('bge-small-en');
    store.add([
      { id: 'a', page: 1, text: 'clouds and rain', embedding: new Float32Array([1, 0]) },
      { id: 'b', page: 2, text: 'fractions', embedding: new Float32Array([0, 1]) },
    ]);
    store.reembed('lexical', [new Float32Array([0, 2]), new Float32Array([3, 0])]);
    expect(store.embedder).toBe('lexical');
    expect(store.search(new Float32Array([1, 0]), 1)[0]!.chunk.id).toBe('b');
    expect(() => store.reembed('lexical', [])).toThrow();
  });
});
