import { encryptSession, decryptSession } from '@/lib/util/crypto';
import type { PageImage } from '@/lib/ingest/readers';
import { FIGURES } from './select';

// Page pictures for one chapter (page → JPEG data URL), encrypted like the
// session but stored separately so the per-turn session save never rewrites
// megabytes of images.

export type FigureMap = ReadonlyMap<number, string>;

const keyFor = (chapterKey: string): string => `curio.figures.${chapterKey}`;
const hasStorage = (): boolean => typeof chrome !== 'undefined' && !!chrome.storage?.local;

export async function saveFigures(chapterKey: string, figures: FigureMap): Promise<void> {
  if (!hasStorage()) return;
  if (figures.size === 0) return deleteFigures(chapterKey);
  try {
    const plaintext = JSON.stringify([...figures.entries()]);
    await chrome.storage.local.set({ [keyFor(chapterKey)]: await encryptSession(plaintext) });
  } catch (err) {
    console.error('[Curio] Failed to save chapter pictures:', err);
  }
}

export async function loadFigures(chapterKey: string): Promise<FigureMap> {
  if (!hasStorage()) return new Map();
  try {
    const data = await chrome.storage.local.get(keyFor(chapterKey));
    const cipher = data[keyFor(chapterKey)];
    if (typeof cipher !== 'string') return new Map();
    const entries: unknown = JSON.parse(await decryptSession(cipher));
    if (!Array.isArray(entries)) return new Map();
    const valid = entries.filter(
      (e): e is [number, string] =>
        Array.isArray(e) && typeof e[0] === 'number' && typeof e[1] === 'string' && e[1].startsWith('data:image/jpeg;base64,'),
    );
    return new Map(valid);
  } catch (err) {
    console.error('[Curio] Failed to load chapter pictures:', err);
    return new Map();
  }
}

export async function deleteFigures(chapterKey: string): Promise<void> {
  if (!hasStorage()) return;
  await chrome.storage.local.remove(keyFor(chapterKey));
}

export async function clearAllFigures(): Promise<void> {
  if (!hasStorage()) return;
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all).filter((k) => k.startsWith('curio.figures.'));
  if (keys.length > 0) await chrome.storage.local.remove(keys);
}

// Downscale a page picture to a small JPEG data URL (browser only).
export async function toThumbnail(img: PageImage): Promise<string> {
  const bytes = Uint8Array.from(atob(img.dataBase64), (c) => c.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes], { type: img.mimeType }));
  const scale = Math.min(1, FIGURES.maxWidth / bitmap.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  ctx.fillStyle = '#fff'; // transparent PNG regions → white, not black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', FIGURES.jpegQuality);
}
