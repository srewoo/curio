import type { Chunk, RetrievedChunk } from '@/types/session';

// Lexical rescue for retrieval (hybrid search). Embedding models can miss rare
// technical words — measured: multilingual MiniLM scores "संघनन क्या होता है?"
// ("what is condensation?") at 0.12 against the very passage defining संघनन,
// the same as an off-topic question. If a content word of the question appears
// verbatim in the chapter, the question is about the chapter, and the passage
// containing it must be in the context.

// Function words in the supported languages; too common to mean anything.
const STOPWORDS = new Set([
  'what', 'which', 'when', 'where', 'why', 'how', 'who', 'whom', 'this', 'that', 'these', 'those', 'with', 'from', 'into',
  'about', 'does', 'have', 'there', 'their', 'they', 'them', 'then', 'than', 'your', 'will', 'would', 'could', 'should',
  'explain', 'tell', 'please', 'mean', 'means', 'happens', 'happen', 'called',
  'क्या', 'होता', 'होती', 'होते', 'किसे', 'कहते', 'कैसे', 'क्यों', 'कौन', 'किसको', 'इसमें', 'उसमें', 'मतलब', 'बताओ', 'बताइए', 'समझाओ', 'करते', 'करता', 'करती',
]);

const MIN_CHARS = 4; // code points; Indic words count their vowel signs

export function contentTokens(text: string): string[] {
  const words = text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return [...new Set(words.filter((w) => [...w].length >= MIN_CHARS && !STOPWORDS.has(w)))];
}

// Chunks containing at least one content word of the query, most words first.
export function lexicalHits(query: string, chunks: readonly Chunk[]): Chunk[] {
  const tokens = contentTokens(query);
  if (tokens.length === 0) return [];
  return chunks
    .map((c) => {
      const text = c.text.normalize('NFKC').toLowerCase();
      return { c, n: tokens.filter((t) => text.includes(t)).length };
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .map((x) => x.c);
}

// Merge: up to `maxLexical` lexical hits first (they hold the exact term), then
// the neural ranking, without duplicates, capped at k.
export function mergeHits(neural: readonly RetrievedChunk[], lexical: readonly Chunk[], k: number, maxLexical = 2): RetrievedChunk[] {
  const out: RetrievedChunk[] = [];
  const seen = new Set<string>();
  for (const c of lexical.slice(0, maxLexical)) {
    const scored = neural.find((r) => r.chunk.id === c.id);
    out.push(scored ?? { chunk: c, score: 0 });
    seen.add(c.id);
  }
  for (const r of neural) if (!seen.has(r.chunk.id)) out.push(r);
  return out.slice(0, k);
}
