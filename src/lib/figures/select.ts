import type { PageExtract } from '@/types/session';

// Which pages of a chapter get a saved picture, shown beside answers that cite
// them. Pure: the caller supplies, per page, what it knows.

export const FIGURES = {
  maxPages: 30, // per chapter — bounds storage (~2–3 MB)
  maxWidth: 720, // px
  jpegQuality: 0.6,
} as const;

export interface FigureCandidate {
  readonly page: number;
  // Photo upload or scanned page: the picture IS the page (always useful).
  readonly photo: boolean;
  // Text-layer page that draws images/diagrams (pdf operator scan).
  readonly drawsFigure: boolean;
}

const FIGURE_MARK = /\[(FIGURE|TABLE)\b/i;

// The vision extractor marks figures/tables in its transcription.
export function markdownHasFigure(markdown: string): boolean {
  return FIGURE_MARK.test(markdown);
}

// Photo pages with a figure mark first (the page needs its picture most), then
// text pages that draw a figure, then other photo pages; in page order within
// each group, capped.
export function selectFigurePages(pages: readonly PageExtract[], candidates: readonly FigureCandidate[], max: number = FIGURES.maxPages): number[] {
  const ok = new Map(pages.filter((p) => p.status === 'ok').map((p) => [p.index, p.markdown]));
  const rank = (c: FigureCandidate): number => {
    const md = ok.get(c.page);
    if (md === undefined) return -1;
    if (c.photo && markdownHasFigure(md)) return 0;
    if (c.drawsFigure) return 1;
    if (c.photo) return 2;
    return -1;
  };
  return candidates
    .map((c) => ({ page: c.page, r: rank(c) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.page - b.page)
    .slice(0, max)
    .map((x) => x.page)
    .sort((a, b) => a - b);
}

// Pages cited in a tutor reply, e.g. "[p. 3]" → 3, unique, in order.
export function citedPages(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/\[p\.\s*(\d+)\]/g)) {
    const n = Number(m[1]);
    if (!out.includes(n)) out.push(n);
  }
  return out;
}
