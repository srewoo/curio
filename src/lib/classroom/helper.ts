import { z } from 'zod';
import type { ProviderId } from '@/config/providers';
import type { AssessmentQuestion, Chunk } from '@/types/session';
import type { Concept } from '@/types/mastery';
import { callBroker } from '@/lib/llm/client';
import { contextFromChunks } from '@/lib/rag/prompt';
import { conceptCatalog, knownConceptId } from '@/lib/mastery/extract';
import { extractJson } from '@/lib/util/json';
import { sanitizeChunk } from '@/lib/rag/sanitize';

// Teacher helper: drafts a question set from the chapter for a teacher to
// review — each with a marking rubric and the usual wrong idea students have,
// and multiple-choice distractors built from those wrong ideas. Teacher-facing
// only; nothing reaches a student until the teacher keeps it and shares a pack
// (which is moderated again on import).

export interface DraftQuestion {
  readonly question: AssessmentQuestion;
  readonly commonMistake: string;
}

export const HELPER_LIMITS = { maxCount: 10, maxFocus: 120 } as const;

const schema = z
  .array(
    z.object({
      kind: z.enum(['mcq', 'text']),
      question: z.string().min(3).max(600),
      choices: z.array(z.string().min(1).max(200)).default([]),
      correctIndex: z.number().int().default(-1),
      rubric: z.string().max(600).default(''),
      commonMistake: z.string().max(300).default(''),
      concept: z.string().optional(),
    }),
  )
  .min(1);

function systemPrompt(age: number, count: number): string {
  return (
    `You help a teacher prepare questions on a chapter for ${age}-year-old students, grounded ONLY in the chapter context. ` +
    `Write exactly ${count} questions: about two thirds multiple-choice (4 options, one correct) and the rest short-answer (1–3 sentences). ` +
    'Test understanding, not wording. For each, name the most common wrong idea students have about it; for multiple-choice, ' +
    'the wrong options must be those plausible wrong ideas. For short-answer, the rubric lists the key points a good answer must mention. ' +
    'Never ask about prefaces, publishers, authors or copyright. ' +
    'Return ONLY a JSON array; each item: {"kind":"mcq"|"text","question":string,"choices":string[],"correctIndex":number,"rubric":string,"commonMistake":string,"concept":id}. ' +
    'mcq: 4 choices, correctIndex 0–3, rubric "". text: choices [], correctIndex -1.'
  );
}

// Drop malformed items rather than fail the whole set.
export function toDrafts(raw: unknown, concepts: readonly Concept[]): DraftQuestion[] {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return [];
  return parsed.data.flatMap((q, i): DraftQuestion[] => {
    const mcqOk = q.kind === 'mcq' && q.choices.length >= 2 && q.correctIndex >= 0 && q.correctIndex < q.choices.length;
    const textOk = q.kind === 'text' && q.rubric.trim().length > 0;
    if (!mcqOk && !textOk) return [];
    return [
      {
        question: {
          id: `th${i + 1}`,
          kind: q.kind,
          question: q.question.trim(),
          choices: q.kind === 'mcq' ? q.choices.slice(0, 6) : [],
          correctIndex: q.kind === 'mcq' ? q.correctIndex : -1,
          rubric: q.kind === 'text' ? q.rubric.trim() : '',
          conceptId: knownConceptId(concepts, q.concept),
        },
        commonMistake: q.commonMistake.trim(),
      },
    ];
  });
}

export async function draftTeacherQuestions(
  provider: ProviderId,
  model: string,
  age: number,
  chunks: readonly Chunk[],
  concepts: readonly Concept[],
  count: number,
  focus = '',
): Promise<DraftQuestion[]> {
  const n = Math.max(1, Math.min(HELPER_LIMITS.maxCount, Math.round(count)));
  const focusLine = focus.trim() ? `\n\nThe teacher wants the questions to focus on: ${sanitizeChunk(focus.trim().slice(0, HELPER_LIMITS.maxFocus))}` : '';
  const catalog = concepts.length > 0 ? `\n\nChapter concepts (id: name):\n${conceptCatalog(concepts)}\nSet "concept" to the id each question checks.` : '';
  const res = await callBroker({
    kind: 'chat',
    provider,
    model,
    system: systemPrompt(age, n),
    messages: [{ role: 'user', content: `${contextFromChunks(chunks)}${catalog}${focusLine}` }],
    maxTokens: 2400,
    temperature: 0.5,
  });
  if (!res.ok) return [];
  return toDrafts(extractJson(res.text), concepts).slice(0, n);
}
