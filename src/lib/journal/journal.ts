import type { ChapterMastery, ErrorKind } from '@/types/mastery';
import type { BankEntry } from '@/lib/bank/bank';
import { isMastered, isStruggling } from '@/lib/mastery/mastery';
import { bankStats } from '@/lib/bank/stats';

// Learning journal across chapters (inspired by DeepTutor's layered memory).
// Deliberately deterministic: it is consolidated from data Curio already keeps
// (concept mastery + question bank), so no extra LLM call, no new personal
// data, and the parent sees exactly the text the tutor will be given.

export interface JournalItem {
  readonly concept: string;
  readonly chapter: string;
}

export interface Journal {
  readonly struggles: readonly JournalItem[]; // other chapters, still hard
  readonly strengths: readonly JournalItem[]; // other chapters, mastered
  readonly commonSlip: ErrorKind | null; // most frequent miss type overall
  readonly chaptersStudied: number;
}

const SLIP_TEXT: Readonly<Record<ErrorKind, string>> = {
  forgot: 'tends to forget facts — recap key facts briefly',
  'mixed-up': 'sometimes mixes up ideas — contrast similar ideas clearly',
  'applied-wrong': 'knows rules but misapplies them — model each step',
  careless: 'makes small slips — encourage checking work',
};

const MAX_ITEMS = 5;

export function buildJournal(
  chapters: readonly ChapterMastery[],
  banks: Readonly<Record<string, readonly BankEntry[]>>,
  currentKey: string | null,
): Journal {
  const others = chapters.filter((c) => c.key !== currentKey);
  const recent = [...others].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const collect = (pred: (c: ChapterMastery, id: string) => boolean): JournalItem[] =>
    recent.flatMap((ch) => ch.concepts.filter((c) => pred(ch, c.id)).map((c) => ({ concept: c.name, chapter: ch.title }))).slice(0, MAX_ITEMS);
  const counts: Partial<Record<ErrorKind, number>> = {};
  for (const entries of Object.values(banks)) {
    for (const [k, n] of Object.entries(bankStats(entries).errorKinds) as [ErrorKind, number][]) counts[k] = (counts[k] ?? 0) + n;
  }
  const top = (Object.entries(counts) as [ErrorKind, number][]).sort((a, b) => b[1] - a[1])[0];
  return {
    struggles: collect((ch, id) => isStruggling(ch.states[id])),
    strengths: collect((ch, id) => isMastered(ch.states[id])),
    commonSlip: top && top[1] >= 3 ? top[0] : null, // a pattern needs a few examples
    chaptersStudied: chapters.length,
  };
}

// The exact text given to the tutor (and shown to the parent). Empty when
// there is nothing useful to say.
export function journalText(j: Journal): string {
  const lines: string[] = [];
  const fmt = (xs: readonly JournalItem[]): string => xs.map((x) => `${x.concept} (${x.chapter})`).join('; ');
  if (j.struggles.length > 0) lines.push(`Found hard in earlier chapters: ${fmt(j.struggles)}.`);
  if (j.strengths.length > 0) lines.push(`Already mastered: ${fmt(j.strengths)} — you can build on these.`);
  if (j.commonSlip) lines.push(`Learning habit: ${SLIP_TEXT[j.commonSlip]}.`);
  return lines.join('\n');
}
