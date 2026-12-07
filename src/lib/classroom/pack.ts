import { z } from 'zod';
import type { AssessmentQuestion } from '@/types/session';
import type { Concept } from '@/types/mastery';

// Teacher packs: a teacher (or parent) using Curio on a chapter exports a set of
// questions as a small file; students who have the same chapter import it and
// practise those exact questions, graded against THEIR copy of the chapter.
// No server: the file travels however the class already shares files. It holds
// questions only — never chapter text or anyone's answers — and is untrusted
// input on import (strict schema here, moderation in the UI flow).

export const PACK_FORMAT = 'curio-teacher-pack';
export const PACK_LIMITS = { maxQuestions: 30, maxBytes: 200_000, maxNote: 500 } as const;

const questionSchema = z
  .object({
    kind: z.enum(['mcq', 'text']),
    question: z.string().trim().min(3).max(600),
    choices: z.array(z.string().trim().min(1).max(200)).max(6),
    correctIndex: z.number().int().min(-1).max(5),
    rubric: z.string().max(600),
    conceptName: z.string().max(80).optional(),
  })
  .strict()
  .refine((q) => (q.kind === 'mcq' ? q.choices.length >= 2 && q.correctIndex >= 0 && q.correctIndex < q.choices.length : q.choices.length === 0 && q.correctIndex === -1), {
    message: 'question shape does not match its kind',
  });

const packSchema = z
  .object({
    format: z.literal(PACK_FORMAT),
    version: z.literal(1),
    chapterTitle: z.string().trim().min(1).max(120),
    createdAt: z.string().max(40),
    note: z.string().max(PACK_LIMITS.maxNote).optional(),
    questions: z.array(questionSchema).min(1).max(PACK_LIMITS.maxQuestions),
  })
  .strict();

export type TeacherPack = z.infer<typeof packSchema>;
export type PackQuestion = TeacherPack['questions'][number];

export function buildPack(
  chapterTitle: string,
  questions: readonly Omit<AssessmentQuestion, 'id'>[],
  concepts: readonly Concept[],
  note: string,
  now: Date,
): TeacherPack {
  const names = new Map(concepts.map((c) => [c.id, c.name]));
  const trimmedNote = note.trim().slice(0, PACK_LIMITS.maxNote);
  return {
    format: PACK_FORMAT,
    version: 1,
    chapterTitle: chapterTitle.slice(0, 120),
    createdAt: now.toISOString(),
    ...(trimmedNote ? { note: trimmedNote } : {}),
    questions: questions.slice(0, PACK_LIMITS.maxQuestions).map((q) => ({
      kind: q.kind,
      question: q.question.slice(0, 600),
      choices: q.kind === 'mcq' ? q.choices.map((c) => c.slice(0, 200)).slice(0, 6) : [],
      correctIndex: q.kind === 'mcq' ? q.correctIndex : -1,
      rubric: q.rubric.slice(0, 600),
      ...(q.conceptId && names.has(q.conceptId) ? { conceptName: names.get(q.conceptId)!.slice(0, 80) } : {}),
    })),
  };
}

export type ParsedPack = { readonly ok: true; readonly pack: TeacherPack } | { readonly ok: false; readonly error: string };

export function parsePack(raw: string): ParsedPack {
  if (raw.length > PACK_LIMITS.maxBytes) return { ok: false, error: 'That file is too big to be a Curio teacher pack.' };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, error: "That file isn't a Curio teacher pack." };
  }
  const parsed = packSchema.safeParse(data);
  if (!parsed.success) return { ok: false, error: "That teacher pack is damaged or from a newer Curio. Ask for it again." };
  return { ok: true, pack: parsed.data };
}

// Pack questions → quiz questions for THIS student's chapter. Concepts are
// matched by name (ids differ between devices); unmatched ones stay untagged.
export function packQuestions(pack: TeacherPack, concepts: readonly Concept[]): AssessmentQuestion[] {
  const byName = new Map(concepts.map((c) => [c.name.trim().toLowerCase(), c.id]));
  return pack.questions.map((q, i) => ({
    id: `tp${i + 1}`,
    kind: q.kind,
    question: q.question,
    choices: q.choices,
    correctIndex: q.correctIndex,
    rubric: q.rubric,
    conceptId: q.conceptName ? byName.get(q.conceptName.trim().toLowerCase()) : undefined,
  }));
}

// All text a student will see, for the moderation gate.
export function packText(pack: TeacherPack): string {
  return [pack.note ?? '', ...pack.questions.flatMap((q) => [q.question, ...q.choices])].join('\n');
}

const norm = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// Loose check that the student opened the chapter the pack was made for.
export function samePackChapter(pack: TeacherPack, chapterTitle: string): boolean {
  const a = norm(pack.chapterTitle);
  const b = norm(chapterTitle);
  return a === b || a.includes(b) || b.includes(a);
}

export function packFileName(chapterTitle: string): string {
  const base = norm(chapterTitle).replace(/\s+/g, '-').slice(0, 60) || 'chapter';
  return `${base}.curio-pack.json`;
}
