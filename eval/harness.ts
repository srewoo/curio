import { chunkPages } from '@/lib/index/chunk';
import { lexicalEmbed } from '@/lib/index/fallback-embed';
import { VectorStore } from '@/lib/index/vector-store';
import type { RetrievedChunk } from '@/types/session';
import { CHAPTERS, type ChapterId } from './fixtures';

// Build the real index (real chunker + real lexical embedder + real store) for
// one fixture chapter. Shared by the retrieval test and the faithfulness script.
export function buildStore(chapter: ChapterId): VectorStore {
  const store = new VectorStore();
  const chunks = chunkPages(CHAPTERS[chapter]).map((c, i) => ({
    id: `${chapter}-${i}`,
    page: c.page,
    text: c.text,
    embedding: lexicalEmbed(c.text),
  }));
  store.add(chunks);
  return store;
}

export function search(store: VectorStore, question: string, k: number): RetrievedChunk[] {
  return store.search(lexicalEmbed(question), k);
}

// 1-based rank of the first retrieved chunk whose page is expected, or null.
export function firstHitRank(hits: readonly RetrievedChunk[], pages: readonly number[]): number | null {
  const i = hits.findIndex((h) => pages.includes(h.chunk.page));
  return i === -1 ? null : i + 1;
}
