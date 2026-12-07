import { z } from 'zod';
import type { Settings } from '@/types/settings';
import type { Concept } from '@/types/mastery';
import type { RetrievedChunk } from '@/types/session';
import { callBroker } from '@/lib/llm/client';
import { buildContextBlock } from '@/lib/rag/prompt';
import { extractJson } from '@/lib/util/json';
import { buildTutorSystemPrompt, type TutorPromptOptions } from '@/lib/safety/system-prompt';
import { needsSecondPass, reviewDraft } from '@/lib/safety/second-pass';
import { keepValidCitations } from '@/lib/rag/citations';

// Content for one lesson step: a short grounded mini-lesson and one multiple-
// choice check. Uses the tutor system prompt (age voice, grounding, safety),
// and young children only see it after the second-pass safety review.

export interface LessonCheck {
  readonly question: string;
  readonly choices: readonly string[];
  readonly correctIndex: number;
  readonly explanation: string;
}

export interface LessonContent {
  readonly lesson: string; // Markdown with [p. N] citations
  readonly check: LessonCheck;
}

const schema = z.object({
  lesson: z.string().min(20),
  check: z.object({
    question: z.string().min(3),
    choices: z.array(z.string().min(1)).length(4),
    correctIndex: z.number().int().min(0).max(3),
    explanation: z.string().default(''),
  }),
});

function lessonInstruction(concept: Concept, attempt: 1 | 2, age: number): string {
  const length = age <= 8 ? '3–5 very short sentences' : age <= 12 ? '2 short paragraphs' : '2–3 paragraphs';
  const angle =
    attempt === 1
      ? 'Explain it clearly with one concrete everyday example.'
      : 'The student missed the check question last time. Explain it a DIFFERENT way: a new analogy or a worked example, simpler words, and point out the usual mix-up.';
  return (
    `Teach the idea "${concept.name}" from this chapter as a short mini-lesson (${length}). ${angle} ` +
    'Cite pages like [p. 3]. Do not ask the student a question inside the lesson. ' +
    'Then write ONE multiple-choice question (4 options, one correct) that checks understanding, not memory of wording' +
    (attempt === 2 ? ', different from a question you might have asked before' : '') +
    '. Return ONLY JSON: {"lesson": markdown string, "check": {"question": string, "choices": [4 strings], "correctIndex": 0-3, "explanation": "1 sentence on why it is right"}}.'
  );
}

export async function teachConcept(
  settings: Settings,
  concept: Concept,
  retrieved: readonly RetrievedChunk[],
  attempt: 1 | 2,
  tutor: TutorPromptOptions = {},
): Promise<LessonContent | null> {
  const res = await callBroker({
    kind: 'chat',
    provider: settings.provider,
    model: settings.textModel,
    // Explain mode: a lesson explains in full (hint-first is for homework).
    system: buildTutorSystemPrompt(settings.ageBand, settings.language, { ...tutor, mode: 'explain' }),
    messages: [
      {
        role: 'user',
        content: `${buildContextBlock(retrieved)}\n\nReference for this idea: ${concept.back}\n\n${lessonInstruction(concept, attempt, settings.ageBand)}`,
      },
    ],
    maxTokens: 900,
    temperature: attempt === 1 ? 0.3 : 0.6,
  });
  if (!res.ok) return null;
  const parsed = schema.safeParse(extractJson(res.text));
  if (!parsed.success) return null;
  const pages = new Set(retrieved.map((r) => r.chunk.page));
  const content: LessonContent = { lesson: keepValidCitations(parsed.data.lesson, pages), check: parsed.data.check };
  if (needsSecondPass(settings.ageBand)) {
    const all = [content.lesson, content.check.question, ...content.check.choices, content.check.explanation].join('\n');
    if ((await reviewDraft(settings.provider, all, settings.textModel)) !== 'safe') return null; // fail closed
  }
  return content;
}
