import type { ChapterId } from './fixtures';

export type QuestionKind = 'direct' | 'paraphrase' | 'kid' | 'out-of-chapter';

export interface GoldenItem {
  readonly id: string;
  readonly chapter: ChapterId;
  readonly kind: QuestionKind;
  readonly question: string;
  // 1-based fixture pages that contain the answer. Empty = not in the chapter.
  readonly pages: readonly number[];
}

type Row = readonly [kind: QuestionKind, question: string, pages: readonly number[]];

// Compact row -> GoldenItem builder so the data files stay short and readable.
export function build(chapter: ChapterId, prefix: string, rows: readonly Row[]): readonly GoldenItem[] {
  return rows.map(([kind, question, pages], i) => ({
    id: `${prefix}-${String(i + 1).padStart(2, '0')}`,
    chapter,
    kind,
    question,
    pages,
  }));
}
