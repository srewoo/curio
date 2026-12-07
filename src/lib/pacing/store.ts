import { readEncryptedJson, writeEncryptedJson } from '@/lib/storage/encrypted-json';
import { isDay, type StudyGoal } from './pacing';

// Test dates per chapter, encrypted like other learning data.
const KEY = 'curio.goals';

type Goals = Record<string, StudyGoal>;

async function all(): Promise<Goals> {
  const raw = await readEncryptedJson<unknown>(KEY, {});
  if (!raw || typeof raw !== 'object') return {};
  const out: Goals = {};
  for (const [k, g] of Object.entries(raw as Record<string, unknown>)) {
    const goal = g as Partial<StudyGoal>;
    if (typeof goal.examDate === 'string' && isDay(goal.examDate) && typeof goal.setAt === 'string' && isDay(goal.setAt)) {
      out[k] = { chapterKey: k, examDate: goal.examDate, setAt: goal.setAt };
    }
  }
  return out;
}

export async function loadGoal(chapterKey: string): Promise<StudyGoal | null> {
  return (await all())[chapterKey] ?? null;
}

export async function saveGoal(goal: StudyGoal): Promise<void> {
  await writeEncryptedJson(KEY, { ...(await all()), [goal.chapterKey]: goal });
}

export async function deleteGoal(chapterKey: string): Promise<void> {
  const goals = await all();
  delete goals[chapterKey];
  await writeEncryptedJson(KEY, goals);
}
