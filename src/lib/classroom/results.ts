import { z } from 'zod';
import type { ErrorKind } from '@/types/mastery';
import type { GradedItem } from '@/types/session';
import { questionId } from '@/lib/bank/bank';
import type { TeacherPack } from './pack';

// Closing the teacher-pack loop without a server. A student who finished a
// teacher's pack saves a results file (a nickname, a score per question, and
// why a miss missed — never their answer text) and hands it in however the
// class shares files. The teacher opens everyone's files for a class summary:
// who needs help, and which questions most of the class got wrong.

export const RESULTS_FORMAT = 'curio-class-results';
export const RESULTS_LIMITS = { maxBytes: 100_000, maxFiles: 60 } as const;
export const MISSED_BELOW = 0.75;

const ERROR_KINDS = ['forgot', 'mixed-up', 'applied-wrong', 'careless'] as const;

const resultsSchema = z
  .object({
    format: z.literal(RESULTS_FORMAT),
    version: z.literal(1),
    packId: z.string().max(40),
    chapterTitle: z.string().max(120),
    nickname: z.string().max(30),
    completedAt: z.string().max(40),
    items: z
      .array(
        z
          .object({
            index: z.number().int().min(0).max(29),
            question: z.string().max(600),
            score: z.number().min(0).max(1),
            errorKind: z.enum(ERROR_KINDS).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(30),
  })
  .strict();

export type StudentResults = z.infer<typeof resultsSchema>;

// Same pack → same id on every device (question texts only).
export const packIdOf = (pack: TeacherPack): string => questionId(pack.questions.map((q) => q.question).join('\n'));

// Nicknames only: letters, spaces, hyphens and apostrophes — no digits or @,
// so an email address or phone number can't be put in a results file.
export function nicknameError(raw: string): string | null {
  const n = raw.trim();
  if (n.length === 0) return 'Type a nickname or first name.';
  if (n.length > 30) return 'Keep it under 30 letters.';
  if (!/^[\p{L}\p{M}][\p{L}\p{M} '’-]*$/u.test(n)) return 'Use letters only — no numbers, emails or symbols.';
  return null;
}

export function buildResults(pack: TeacherPack, nickname: string, graded: readonly GradedItem[], now: Date): StudentResults {
  const items = graded.flatMap((g) => {
    const m = /^tp(\d+)$/.exec(g.question.id);
    const index = m ? Number(m[1]) - 1 : -1;
    if (index < 0 || index >= pack.questions.length) return [];
    return [{ index, question: pack.questions[index]!.question, score: Math.max(0, Math.min(1, g.score)), ...(g.errorKind ? { errorKind: g.errorKind } : {}) }];
  });
  return {
    format: RESULTS_FORMAT,
    version: 1,
    packId: packIdOf(pack),
    chapterTitle: pack.chapterTitle,
    nickname: nickname.trim(),
    completedAt: now.toISOString(),
    items,
  };
}

export function parseResults(raw: string): StudentResults | null {
  if (raw.length > RESULTS_LIMITS.maxBytes) return null;
  try {
    const parsed = resultsSchema.safeParse(JSON.parse(raw));
    return parsed.success && nicknameError(parsed.data.nickname) === null ? parsed.data : null;
  } catch {
    return null;
  }
}

export type StudentStatus = 'strong' | 'getting-there' | 'needs-help';

export interface StudentRow {
  readonly nickname: string;
  readonly percent: number;
  readonly missed: number;
  readonly status: StudentStatus;
}

export interface QuestionRow {
  readonly index: number;
  readonly question: string;
  readonly answered: number;
  readonly percentRight: number;
  readonly missedBy: readonly string[];
  readonly commonError?: ErrorKind;
}

export interface ClassSummary {
  readonly chapterTitle: string;
  readonly students: readonly StudentRow[]; // weakest first
  readonly questions: readonly QuestionRow[]; // hardest first
  readonly skipped: number; // files for a different pack
}

const statusOf = (pct: number): StudentStatus => (pct >= 80 ? 'strong' : pct >= 50 ? 'getting-there' : 'needs-help');

export function classSummary(all: readonly StudentResults[]): ClassSummary | null {
  if (all.length === 0) return null;
  // The pack most files belong to; others are counted as skipped.
  const counts = new Map<string, number>();
  for (const r of all) counts.set(r.packId, (counts.get(r.packId) ?? 0) + 1);
  const packId = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
  // One row per nickname: the latest attempt wins.
  const latest = new Map<string, StudentResults>();
  for (const r of all.filter((x) => x.packId === packId)) {
    const key = r.nickname.toLowerCase();
    const prev = latest.get(key);
    if (!prev || prev.completedAt < r.completedAt) latest.set(key, r);
  }
  const results = [...latest.values()];

  const students = results
    .map((r) => {
      const percent = Math.round((100 * r.items.reduce((s, i) => s + i.score, 0)) / r.items.length);
      return { nickname: r.nickname, percent, missed: r.items.filter((i) => i.score < MISSED_BELOW).length, status: statusOf(percent) };
    })
    .sort((a, b) => a.percent - b.percent || a.nickname.localeCompare(b.nickname));

  const byQ = new Map<number, { question: string; scores: number[]; missedBy: string[]; errors: ErrorKind[] }>();
  for (const r of results) {
    for (const i of r.items) {
      const row = byQ.get(i.index) ?? { question: i.question, scores: [], missedBy: [], errors: [] };
      row.scores.push(i.score);
      if (i.score < MISSED_BELOW) row.missedBy.push(r.nickname);
      if (i.errorKind) row.errors.push(i.errorKind);
      byQ.set(i.index, row);
    }
  }
  const questions = [...byQ.entries()]
    .map(([index, q]) => ({
      index,
      question: q.question,
      answered: q.scores.length,
      percentRight: Math.round((100 * q.scores.filter((s) => s >= MISSED_BELOW).length) / q.scores.length),
      missedBy: q.missedBy,
      commonError: mostCommon(q.errors),
    }))
    .sort((a, b) => a.percentRight - b.percentRight || a.index - b.index);

  return { chapterTitle: results[0]!.chapterTitle, students, questions, skipped: all.length - all.filter((x) => x.packId === packId).length };
}

function mostCommon<T>(xs: readonly T[]): T | undefined {
  const c = new Map<T, number>();
  for (const x of xs) c.set(x, (c.get(x) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export function resultsFileName(nickname: string, chapterTitle: string): string {
  const slug = (s: string): string => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40);
  return `${slug(nickname) || 'student'}-${slug(chapterTitle) || 'chapter'}.curio-results.json`;
}
