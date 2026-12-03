import type { ProviderId } from '@/config/providers';
import { INGEST_LIMITS } from '@/config/constants';
import { docxToText, imageFileToPage, readPdf, txtToText } from '@/lib/ingest/readers';
import { extractPage } from '@/lib/ingest/vision-extract';
import { moderateText } from '@/lib/ingest/moderate';

// Read a worksheet or past test the child (or a parent) supplies, as plain
// text. Same readers and vision moderation gate as chapter ingest, but capped
// small: a test is a few pages, and every scanned page costs a vision call.

export const SOURCE_LIMITS = { maxChars: 12_000, maxVisionPages: 4, maxBytes: 20 * 1024 * 1024 } as const;

export type SourceText = { readonly ok: true; readonly text: string } | { readonly ok: false; readonly error: string };

const ext = (name: string): string => name.toLowerCase().split('.').pop() ?? '';

export function clampSource(text: string): string {
  const t = text.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return t.length > SOURCE_LIMITS.maxChars ? t.slice(0, SOURCE_LIMITS.maxChars) : t;
}

async function visionText(provider: ProviderId, visionModel: string, image: Parameters<typeof extractPage>[2]): Promise<SourceText> {
  const out = await extractPage(provider, visionModel, image);
  if (out.status === 'ok') return { ok: true, text: out.markdown };
  if (out.status === 'rejected') return { ok: false, error: "That file doesn't look like school work, so Curio can't use it." };
  return { ok: false, error: "Couldn't read that picture. Try a clearer photo." };
}

async function pdfText(file: File, provider: ProviderId, visionModel: string): Promise<SourceText> {
  const book = await readPdf(file, INGEST_LIMITS.pdfTextMinChars);
  const parts: string[] = [];
  let visionUsed = 0;
  for (const page of book.pages) {
    if (page.text) {
      parts.push(page.text);
      continue;
    }
    if (visionUsed >= SOURCE_LIMITS.maxVisionPages) continue;
    visionUsed++;
    const r = await visionText(provider, visionModel, await page.image());
    if (!r.ok) return r;
    parts.push(r.text);
  }
  return { ok: true, text: parts.join('\n\n') };
}

// Text that skipped the vision gate (typed/pasted, .txt, .docx, text-layer PDF)
// gets the same suitability check as captured web pages. Fails closed.
export async function moderatedSource(text: string, provider: ProviderId, textModel: string): Promise<SourceText> {
  const clean = clampSource(text);
  if (clean.length < 20) return { ok: false, error: "Couldn't find any questions in that." };
  const verdict = await moderateText(provider, textModel, clean);
  return verdict.ok ? { ok: true, text: clean } : { ok: false, error: `Curio can't use that: ${verdict.reason}` };
}

export interface SourceModels {
  readonly provider: ProviderId;
  readonly textModel: string;
  readonly visionModel: string;
}

export async function readSourceFile(file: File, models: SourceModels): Promise<SourceText> {
  const { provider, visionModel } = models;
  if (file.size > SOURCE_LIMITS.maxBytes) return { ok: false, error: 'That file is too big for a worksheet (20 MB max).' };
  const e = ext(file.name);
  let res: SourceText;
  try {
    if (file.type.startsWith('image/')) {
      // The vision extractor is itself the safety gate for photos.
      const r = await visionText(provider, visionModel, await imageFileToPage(file));
      return r.ok ? { ok: true, text: clampSource(r.text) } : r;
    }
    if (e === 'pdf') res = await pdfText(file, provider, visionModel);
    else if (e === 'docx') res = { ok: true, text: await docxToText(file) };
    else if (e === 'txt') res = { ok: true, text: await txtToText(file) };
    else return { ok: false, error: 'Use a photo, PDF, Word (.docx) or text file.' };
  } catch (err) {
    console.error('[Curio] Failed to read source file', err);
    return { ok: false, error: "Couldn't open that file." };
  }
  return res.ok ? moderatedSource(res.text, provider, models.textModel) : res;
}
