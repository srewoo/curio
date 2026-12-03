import type { LearningPath } from '@/types/path';
import { readEncryptedJson, writeEncryptedJson } from '@/lib/storage/encrypted-json';

// Encrypted per-chapter learning paths, keyed like mastery so deletes cascade.
const PATHS_KEY = 'curio.paths';
type PathMap = Record<string, LearningPath>;

const readMap = (): Promise<PathMap> => readEncryptedJson<PathMap>(PATHS_KEY, {});

export async function loadPath(chapterKey: string): Promise<LearningPath | null> {
  return (await readMap())[chapterKey] ?? null;
}

export async function savePath(path: LearningPath): Promise<void> {
  const map = await readMap();
  map[path.chapterKey] = path;
  await writeEncryptedJson(PATHS_KEY, map);
}

export async function deletePath(chapterKey: string): Promise<void> {
  const map = await readMap();
  if (!map[chapterKey]) return;
  delete map[chapterKey];
  await writeEncryptedJson(PATHS_KEY, map);
}

export async function clearAllPaths(): Promise<void> {
  await writeEncryptedJson(PATHS_KEY, {});
}
