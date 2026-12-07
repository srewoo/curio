import { describe, expect, it } from 'vitest';
import type { PageExtract } from '@/types/session';
import { citedPages, markdownHasFigure, selectFigurePages } from './select';

const page = (index: number, markdown: string, status: PageExtract['status'] = 'ok'): PageExtract => ({ index, sourceName: `p${index}`, markdown, status });

describe('selectFigurePages', () => {
  const pages = [page(1, 'Text only'), page(2, '[FIGURE: the water cycle]'), page(3, 'Some text'), page(4, 'Rejected', 'rejected'), page(5, 'Plain photo')];

  it('ranks figure photos, then drawn figures, then other photos', () => {
    const got = selectFigurePages(pages, [
      { page: 5, photo: true, drawsFigure: false },
      { page: 3, photo: false, drawsFigure: true },
      { page: 2, photo: true, drawsFigure: false },
    ], 2);
    expect(got).toEqual([2, 3]);
  });

  it('skips failed/rejected pages and plain text pages', () => {
    const got = selectFigurePages(pages, [
      { page: 4, photo: true, drawsFigure: false },
      { page: 1, photo: false, drawsFigure: false },
    ]);
    expect(got).toEqual([]);
  });
});

describe('markdownHasFigure / citedPages', () => {
  it('spots figure and table marks', () => {
    expect(markdownHasFigure('see [TABLE: rainfall]')).toBe(true);
    expect(markdownHasFigure('a figure of speech')).toBe(false);
  });
  it('lists cited pages once, in order', () => {
    expect(citedPages('Rain falls [p. 3]. Clouds form [p. 2] and [p.3].')).toEqual([3, 2]);
  });
});
