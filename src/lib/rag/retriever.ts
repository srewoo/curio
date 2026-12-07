import { z } from 'zod';
import type { ProviderId } from '@/config/providers';
import type { ChapterSummary, RetrievedChunk } from '@/types/session';
import type { VectorStore } from '@/lib/index/vector-store';
import { embedWith } from '@/lib/index/embeddings';
import type { EmbedderId } from '@/lib/index/embedder-choice';
import { lexicalHits, mergeHits } from './hybrid';
import { callBroker } from '@/lib/llm/client';
import { buildContextBlock, buildSummaryPrompt, FOLLOWUP_INSTRUCTION } from './prompt';
import { extractJson } from '@/lib/util/json';
import { RETRIEVAL } from '@/config/constants';

// Retrieval + auxiliary generations (summary, follow-ups). The main answer is
// streamed by the Chat screen; these helpers are one-shot.

export interface Retrieval {
  readonly chunks: RetrievedChunk[];
  readonly grounded: boolean; // max score ≥ threshold (PRD §6.4/§6.7)
}

// Each embedding space has its own score scale (see RETRIEVAL). 'fallback' is
// the legacy name for the lexical embedder.
export function groundednessThreshold(embedder: EmbedderId | 'fallback' | 'neural' | 'unknown'): number {
  if (embedder === 'lexical' || embedder === 'fallback') return RETRIEVAL.lexicalGroundednessThreshold;
  if (embedder === 'multilingual-minilm') return RETRIEVAL.multilingualGroundednessThreshold;
  return RETRIEVAL.groundednessThreshold;
}

// Re-embed every chunk with `embedder` (index moved to another space).
export async function reindex(store: VectorStore, embedder: EmbedderId): Promise<void> {
  const res = await embedWith(embedder, store.all().map((c) => c.text));
  store.reembed(res.embedder, res.vectors);
}

export async function retrieve(store: VectorStore, query: string): Promise<Retrieval> {
  let q = await embedWith(store.embedder, [query]);
  // The index's model can't run here (any more): move the index to the space
  // the query landed in, so scores stay meaningful.
  if (q.embedder !== store.embedder) {
    await reindex(store, q.embedder);
    q = await embedWith(store.embedder, [query]);
  }
  const neural = store.search(q.vectors[0]!, store.size);
  // English bge handles rare terms; the rescue is for the multilingual model
  // (and lexical mode, where it matches the scoring anyway).
  const lexical = store.embedder === 'bge-small-en' ? [] : lexicalHits(query, store.all());
  const chunks = mergeHits(neural.slice(0, RETRIEVAL.topK), lexical, RETRIEVAL.topK);
  const top = neural[0]?.score ?? 0;
  // Hybrid: grounded if the embedder is confident OR a content word of the
  // question appears verbatim in the chapter (see hybrid.ts).
  return { chunks, grounded: top >= groundednessThreshold(store.embedder) || lexical.length > 0 };
}

const summarySchema = z.object({ overview: z.string(), starters: z.array(z.string()).min(1) });

export async function generateSummary(
  provider: ProviderId,
  model: string,
  title: string,
  retrieved: readonly RetrievedChunk[],
): Promise<ChapterSummary> {
  const fallback: ChapterSummary = {
    title,
    overview: "Let's explore your chapter together. Ask me anything about it!",
    starters: ['What is this chapter about?', 'Explain the main idea simply.', 'Give me an example from it.'],
  };
  const res = await callBroker({
    kind: 'chat',
    provider,
    model,
    system: 'You introduce a chapter to a child, grounded only in the provided context.',
    messages: [{ role: 'user', content: `${buildContextBlock(retrieved)}\n\n${buildSummaryPrompt()}` }],
    maxTokens: 400,
    temperature: 0.4,
  });
  if (!res.ok) return fallback;
  const parsed = summarySchema.safeParse(extractJson(res.text));
  if (!parsed.success) return fallback;
  return { title, overview: parsed.data.overview, starters: parsed.data.starters.slice(0, 3) };
}

export async function generateFollowUps(
  provider: ProviderId,
  model: string,
  retrieved: readonly RetrievedChunk[],
  lastAnswer: string,
): Promise<string[]> {
  const res = await callBroker({
    kind: 'chat',
    provider,
    model,
    system: 'You suggest follow-up questions grounded only in the chapter context.',
    messages: [
      { role: 'user', content: `${buildContextBlock(retrieved)}\n\nYour last answer: ${lastAnswer}\n\n${FOLLOWUP_INSTRUCTION}` },
    ],
    maxTokens: 200,
    temperature: 0.6,
  });
  if (!res.ok) return [];
  const parsed = extractJson<string[]>(res.text);
  return Array.isArray(parsed) ? parsed.filter((s) => typeof s === 'string').slice(0, 3) : [];
}
