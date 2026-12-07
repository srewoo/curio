import { useEffect, useState } from 'react';
import { useCurio } from '@/state/store';
import type { LearningPath } from '@/types/path';
import { loadPath, savePath } from '@/lib/path/store';
import { generatePath } from '@/lib/path/generate';

// The open chapter's learning path: loaded, or planned once (one LLM call) and
// saved. Re-planned when the chapter's concepts were re-extracted.
export function useLearningPath(): { readonly path: LearningPath | null; readonly busy: boolean } {
  const { settings, concepts, chapterKey, vectorStore } = useCurio();
  const [path, setPath] = useState<LearningPath | null>(null);
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    if (!chapterKey || concepts.length === 0) return setBusy(false);
    let live = true;
    setBusy(true);
    void (async () => {
      let p = await loadPath(chapterKey);
      if (p && !p.steps.every((s) => concepts.some((c) => c.id === s.conceptId))) p = null;
      if (!p) {
        const store = vectorStore();
        p = await generatePath(settings.provider, settings.textModel, settings.ageBand, chapterKey, concepts, store?.sample(10) ?? [], new Date());
        if (p) await savePath(p);
      }
      if (live) {
        setPath(p);
        setBusy(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [chapterKey, concepts, settings.provider, settings.textModel, settings.ageBand, vectorStore]);

  return { path, busy };
}
