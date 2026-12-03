import { z } from 'zod';
import type { ProviderId } from '@/config/providers';
import type { Chunk } from '@/types/session';
import type { Concept } from '@/types/mastery';
import type { LearningPath } from '@/types/path';
import { callBroker } from '@/lib/llm/client';
import { contextFromChunks } from '@/lib/rag/prompt';
import { conceptCatalog } from '@/lib/mastery/extract';
import { extractJson } from '@/lib/util/json';
import { repairPath } from './path';

// One LLM call per chapter: order the extracted concepts for teaching, write a
// kid-facing "I can…" objective for each, and name what each builds on.

const stepsSchema = z
  .array(
    z.object({
      concept: z.string(),
      objective: z.string().max(160).default(''),
      needs: z.array(z.string()).max(8).default([]),
    }),
  )
  .min(1);

function systemPrompt(age: number): string {
  return (
    `You plan how a ${age}-year-old should learn a chapter, step by step. ` +
    'Order the given concepts so each comes after the ideas it depends on (simplest foundations first). ' +
    'For each, write an objective starting "I can" in simple words (max 15 words), and list in "needs" the ids ' +
    'of earlier concepts it builds on (often none). Use ONLY the given concept ids. ' +
    'Return ONLY a JSON array: [{"concept": id, "objective": string, "needs": [id]}].'
  );
}

export async function generatePath(
  provider: ProviderId,
  model: string,
  age: number,
  chapterKey: string,
  concepts: readonly Concept[],
  chunks: readonly Chunk[],
  now: Date,
): Promise<LearningPath | null> {
  if (concepts.length === 0) return null;
  const res = await callBroker({
    kind: 'chat',
    provider,
    model,
    system: systemPrompt(age),
    messages: [{ role: 'user', content: `${contextFromChunks(chunks)}\n\nConcepts (id: name):\n${conceptCatalog(concepts)}` }],
    maxTokens: 900,
    temperature: 0.2,
  });
  const parsed = res.ok ? stepsSchema.safeParse(extractJson(res.text)) : null;
  // On failure, fall back to the extraction order so the path still works.
  const raw = parsed?.success
    ? parsed.data.map((s) => ({ conceptId: s.concept, objective: s.objective, prerequisites: s.needs }))
    : [];
  return { chapterKey, steps: repairPath(raw, concepts), createdAt: now.toISOString() };
}
