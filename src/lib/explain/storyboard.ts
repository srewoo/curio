import { z } from 'zod';
import type { ProviderId } from '@/config/providers';
import type { RetrievedChunk } from '@/types/session';
import { callBroker } from '@/lib/llm/client';
import { buildContextBlock } from '@/lib/rag/prompt';
import { extractJson } from '@/lib/util/json';
import { hasArithmeticError } from '@/lib/math/verify';

// "Show me step by step": turn a tutor answer into a short storyboard the child
// steps through, each frame a caption plus an optional diagram or equation.
// Inspired by DeepTutor's math animator, which renders Manim video and has a
// reviewer critique the result. Curio can't run Manim in a browser, so frames
// are Markdown + Mermaid rendered locally, and a local checker (diagram parses,
// arithmetic holds) stands in for the reviewer: bad frames trigger ONE redraft
// with the problems listed, and anything still broken is dropped, not shown.

export interface StoryStep {
  readonly caption: string; // Markdown, may contain $...$ maths
  readonly diagram?: string; // Mermaid source, rendered locally
  readonly math?: string; // one display equation (LaTeX, no $$)
}

export interface Storyboard {
  readonly title: string;
  readonly steps: readonly StoryStep[];
}

const schema = z.object({
  title: z.string().min(1).max(100),
  steps: z
    .array(
      z.object({
        caption: z.string().min(1).max(400),
        diagram: z.string().max(1500).optional().catch(undefined),
        math: z.string().max(300).optional().catch(undefined),
      }),
    )
    .min(2)
    .max(8),
});

export type DiagramValidator = (source: string) => Promise<boolean>;

function systemPrompt(age: number): string {
  return (
    `You turn a tutor's explanation into a 3-6 frame step-by-step storyboard for a ${age}-year-old, ` +
    'using ONLY facts from the explanation and the chapter context. Each frame shows ONE small step. ' +
    'Return ONLY JSON: {"title": string, "steps": [{"caption": "1-2 short sentences (Markdown, $...$ for maths)", ' +
    '"diagram": "optional Mermaid flowchart source WITHOUT code fences", "math": "optional single LaTeX equation without $"}]}. ' +
    'Diagrams: "flowchart LR" or "flowchart TD" only, at most 6 nodes, and ALWAYS double-quote labels, e.g. A["Water (liquid)"]. ' +
    'Build the diagram up across frames when it helps (each frame adds a node). Every calculation must be exactly right.'
  );
}

// Returns the problems found in a frame (empty = good).
export async function frameProblems(step: StoryStep, validate: DiagramValidator): Promise<string[]> {
  const problems: string[] = [];
  if (step.diagram && !(await validate(step.diagram))) problems.push('its Mermaid diagram does not parse');
  if (hasArithmeticError(`${step.caption}\n${step.math ? `$$${step.math}$$` : ''}`)) problems.push('a calculation is wrong');
  return problems;
}

async function draft(args: StoryArgs, feedback: string): Promise<Storyboard | null> {
  const res = await callBroker({
    kind: 'chat',
    provider: args.provider,
    model: args.model,
    system: systemPrompt(args.age),
    messages: [
      {
        role: 'user',
        content: `${buildContextBlock(args.retrieved)}\n\nQuestion: ${args.question}\n\nTutor explanation:\n${args.answer}${feedback}`,
      },
    ],
    maxTokens: 1500,
    temperature: 0.3,
  });
  if (!res.ok) return null;
  const parsed = schema.safeParse(extractJson(res.text));
  return parsed.success ? parsed.data : null;
}

export interface StoryArgs {
  readonly provider: ProviderId;
  readonly model: string;
  readonly age: number;
  readonly question: string;
  readonly answer: string;
  readonly retrieved: readonly RetrievedChunk[];
  readonly validate: DiagramValidator;
}

async function review(sb: Storyboard, validate: DiagramValidator): Promise<string[][]> {
  return Promise.all(sb.steps.map((s) => frameProblems(s, validate)));
}

export async function buildStoryboard(args: StoryArgs): Promise<Storyboard | null> {
  let sb = await draft(args, '');
  if (!sb) return null;
  let problems = await review(sb, args.validate);
  if (problems.some((p) => p.length > 0)) {
    const notes = problems.flatMap((p, i) => (p.length ? [`Frame ${i + 1}: ${p.join('; ')}.`] : [])).join('\n');
    const redraft = await draft(args, `\n\nYour previous storyboard had problems — fix them:\n${notes}`);
    if (redraft) {
      sb = redraft;
      problems = await review(sb, args.validate);
    }
  }
  // Last line of defence: drop a broken diagram but keep its caption; drop a
  // frame whose arithmetic is wrong, since a wrong step teaches a wrong idea.
  const steps = sb.steps.flatMap((s, i): StoryStep[] => {
    const p = problems[i] ?? [];
    if (p.includes('a calculation is wrong')) return [];
    return p.length ? [{ caption: s.caption, math: s.math }] : [s];
  });
  return steps.length >= 2 ? { title: sb.title, steps } : null;
}

// Plain text of a storyboard, for the second-pass safety review.
export function storyboardText(sb: Storyboard): string {
  return [sb.title, ...sb.steps.map((s) => [s.caption, s.math, s.diagram].filter(Boolean).join('\n'))].join('\n\n');
}
