import type { PageExtract } from '@/types/session';
import type { IngestProgress, LazySource } from '@/lib/ingest/pipeline';
import { selectFigurePages, type FigureCandidate } from './select';
import { toThumbnail, type FigureMap } from './store';

// Render the chosen chapter's figure pages to small pictures. Best effort: a
// page that fails to render is skipped; it never fails the import.
export async function collectFigures(
  sources: readonly LazySource[],
  pages: readonly PageExtract[],
  range: { readonly start: number; readonly end: number },
  onProgress: (p: IngestProgress) => void,
): Promise<FigureMap> {
  const candidates: FigureCandidate[] = [];
  for (let page = range.start; page <= Math.min(range.end, sources.length); page++) {
    const src = sources[page - 1];
    if (!src?.picture) continue;
    const photo = src.text === undefined;
    let drawsFigure = false;
    if (!photo && src.hasFigure) {
      try {
        drawsFigure = await src.hasFigure();
      } catch {
        drawsFigure = false;
      }
    }
    if (photo || drawsFigure) candidates.push({ page, photo, drawsFigure });
  }
  const chosen = selectFigurePages(pages, candidates);
  const out = new Map<number, string>();
  for (const [i, page] of chosen.entries()) {
    onProgress({ phase: 'pictures', done: i, total: chosen.length });
    try {
      out.set(page, await toThumbnail(await sources[page - 1]!.picture!()));
    } catch (err) {
      console.warn('[Curio] Skipped a page picture.', page, err);
    }
  }
  return out;
}
