import type { AssessmentQuestion, GradedItem } from '@/types/session';
import { readEncryptedJson, writeEncryptedJson } from '@/lib/storage/encrypted-json';
import { addQuestions, recordGraded, type BankEntry, type BankSource } from './bank';

// Encrypted persistence for the question bank, keyed by normalized chapter key
// (same key as mastery/progress so deleting a chapter can cascade here).
const BANK_KEY = 'curio.bank';
type BankMap = Record<string, BankEntry[]>;

const readMap = (): Promise<BankMap> => readEncryptedJson<BankMap>(BANK_KEY, {});

export async function loadBank(chapterKey: string): Promise<BankEntry[]> {
  return (await readMap())[chapterKey] ?? [];
}

export async function loadAllBanks(): Promise<Readonly<BankMap>> {
  return readMap();
}

async function update(chapterKey: string, fn: (entries: readonly BankEntry[]) => BankEntry[]): Promise<BankEntry[]> {
  const map = await readMap();
  const next = fn(map[chapterKey] ?? []);
  map[chapterKey] = next;
  await writeEncryptedJson(BANK_KEY, map);
  return next;
}

export function saveQuestions(chapterKey: string, qs: readonly AssessmentQuestion[], source: BankSource): Promise<BankEntry[]> {
  return update(chapterKey, (e) => addQuestions(e, qs, source, new Date()));
}

export function saveGraded(chapterKey: string, items: readonly GradedItem[], source: BankSource): Promise<BankEntry[]> {
  return update(chapterKey, (e) => recordGraded(e, items, source, new Date()));
}

export async function removeBankEntry(chapterKey: string, id: string): Promise<BankEntry[]> {
  return update(chapterKey, (e) => e.filter((x) => x.id !== id));
}

export async function deleteBank(chapterKey: string): Promise<void> {
  const map = await readMap();
  if (!map[chapterKey]) return;
  delete map[chapterKey];
  await writeEncryptedJson(BANK_KEY, map);
}

export async function clearAllBanks(): Promise<void> {
  await writeEncryptedJson(BANK_KEY, {});
}
