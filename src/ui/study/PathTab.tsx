import { useEffect, useState } from 'react';
import { useCurio } from '@/state/store';
import type { LearningPath, RecommendationReason, StepStatus } from '@/types/path';
import { loadPath, savePath } from '@/lib/path/store';
import { generatePath } from '@/lib/path/generate';
import { pathPercent, recommend, stepStatus } from '@/lib/path/path';

const STATUS: Readonly<Record<StepStatus, { label: string; cls: string }>> = {
  mastered: { label: 'Mastered', cls: 'bg-sage-tint text-[#0F6E56]' },
  due: { label: 'Review due', cls: 'bg-amber-tint text-amber-ink' },
  learning: { label: 'Learning', cls: 'bg-paper-2 text-ink-2' },
  ready: { label: 'Ready', cls: 'bg-paper-2 text-ink-2' },
  later: { label: 'Later', cls: 'bg-paper text-ink-3' },
};

const WHY: Readonly<Record<RecommendationReason, string>> = {
  'shore-up': 'Let’s strengthen this first — it will make the harder part easier.',
  due: 'Time for a quick review so you don’t forget it.',
  continue: 'You’ve started this one — let’s finish it.',
  next: 'Next on your path.',
  done: 'You’ve mastered everything in this chapter!',
};

// The chapter as an ordered path with "I can…" goals. Progress and the next
// recommendation come from local mastery, so they update for free.
export function PathTab(): JSX.Element {
  const { settings, concepts, mastery, chapterKey, vectorStore, ask, backToChat, startExplain } = useCurio();
  const [path, setPath] = useState<LearningPath | null>(null);
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    if (!chapterKey || concepts.length === 0) return setBusy(false);
    let live = true;
    void (async () => {
      let p = await loadPath(chapterKey);
      // Concepts re-extracted since the path was planned → re-plan.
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

  if (concepts.length === 0) return <p className="text-sm text-ink-2">Curio is still finding the key ideas in this chapter. Check back in a moment.</p>;
  if (busy || !path) return <p className="text-sm text-ink-3">Planning your path…</p>;

  const now = new Date();
  const rec = recommend(path, mastery, now);
  const name = (id: string): string => concepts.find((c) => c.id === id)?.name ?? id;
  const learn = (id: string): void => {
    backToChat();
    void ask(`Teach me about "${name(id)}" from this chapter, step by step.`);
  };

  return (
    <div>
      <div className="curio-card p-4 mb-3 bg-sage-tint border-sage-line">
        <div className="text-[11px] text-ink-3 uppercase tracking-wide mb-1">Up next · {pathPercent(path, mastery)}% mastered</div>
        {rec.conceptId ? (
          <>
            <div className="text-sm font-medium">{name(rec.conceptId)}</div>
            <div className="text-xs text-ink-2 mt-0.5 mb-3">{WHY[rec.reason]}</div>
            <div className="flex gap-2">
              <button className="curio-btn curio-btn-primary" onClick={() => learn(rec.conceptId!)}>Learn it</button>
              <button className="curio-btn" onClick={() => { backToChat(); startExplain(); }}>Explain it back</button>
            </div>
          </>
        ) : (
          <div className="text-sm">{WHY.done}</div>
        )}
      </div>

      <ol className="flex flex-col gap-2">
        {path.steps.map((step, i) => {
          const st = STATUS[stepStatus(step, mastery, now)];
          return (
            <li key={step.conceptId} className="curio-card p-3.5 flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-paper-2 border border-line text-[11px] flex items-center justify-center shrink-0">{i + 1}</span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium">{name(step.conceptId)}</div>
                <div className="text-xs text-ink-2">{step.objective}</div>
                {step.prerequisites.length > 0 && (
                  <div className="text-[11px] text-ink-3 mt-1">Builds on: {step.prerequisites.map(name).join(', ')}</div>
                )}
              </div>
              <span className={`text-[11px] rounded-full px-2 py-0.5 whitespace-nowrap ${st.cls}`}>{st.label}</span>
              <button className="curio-btn py-1 px-2.5 text-xs" onClick={() => learn(step.conceptId)} aria-label={`Learn ${name(step.conceptId)}`}>Learn</button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
