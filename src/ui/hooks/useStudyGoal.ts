import { useCallback, useEffect, useState } from 'react';
import { useCurio } from '@/state/store';
import { computePace, type Pace, type StudyGoal } from '@/lib/pacing/pacing';
import { deleteGoal, loadGoal, saveGoal } from '@/lib/pacing/store';
import { unstudiedConcepts } from '@/lib/mastery/mastery';
import { dayOf } from '@/lib/rewards/rewards';

// The open chapter's test date and the pace towards it.
export function useStudyGoal(): {
  readonly goal: StudyGoal | null;
  readonly pace: Pace | null;
  readonly setExamDate: (day: string) => Promise<void>;
  readonly clear: () => Promise<void>;
} {
  const { chapterKey, concepts, mastery } = useCurio();
  const [goal, setGoal] = useState<StudyGoal | null>(null);

  useEffect(() => {
    setGoal(null);
    if (chapterKey) void loadGoal(chapterKey).then(setGoal);
  }, [chapterKey]);

  const setExamDate = useCallback(
    async (day: string) => {
      if (!chapterKey) return;
      const g: StudyGoal = { chapterKey, examDate: day, setAt: dayOf(new Date()) };
      await saveGoal(g);
      setGoal(g);
    },
    [chapterKey],
  );

  const clear = useCallback(async () => {
    if (!chapterKey) return;
    await deleteGoal(chapterKey);
    setGoal(null);
  }, [chapterKey]);

  const learnt = concepts.length - unstudiedConcepts(mastery).length;
  const pace = goal && concepts.length > 0 ? computePace(goal, concepts.length, learnt, new Date()) : null;
  return { goal, pace, setExamDate, clear };
}
