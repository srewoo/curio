import { useState } from 'react';
import { useCurio } from '@/state/store';
import { draftTeacherQuestions, HELPER_LIMITS, type DraftQuestion } from '@/lib/classroom/helper';
import { saveQuestions } from '@/lib/bank/store';
import type { BankEntry } from '@/lib/bank/bank';
import { checkTopic } from '@/lib/safety/topic-filter';
import { Rendered } from '@/ui/components/Rendered';

// Teacher helper: draft questions (with rubrics and usual mistakes) from the
// chapter, keep the good ones, and add them to the chapter's question bank —
// which is what a teacher pack is made from.
export function TeacherHelperPanel({ onSaved }: { onSaved: (entries: BankEntry[]) => void }): JSX.Element {
  const { settings, concepts, chapterKey, vectorStore } = useCurio();
  const [count, setCount] = useState(6);
  const [focus, setFocus] = useState('');
  const [drafts, setDrafts] = useState<DraftQuestion[]>([]);
  const [keep, setKeep] = useState<ReadonlySet<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function draft(): Promise<void> {
    const store = vectorStore();
    if (!store) return;
    if (focus.trim() && !checkTopic(focus, settings.language).allowed) return setNote("Curio can't write questions on that.");
    setBusy(true);
    setNote(null);
    try {
      const out = await draftTeacherQuestions(settings.provider, settings.textModel, settings.ageBand, store.sample(14), concepts, count, focus);
      setDrafts(out);
      setKeep(new Set(out.map((_, i) => i)));
      if (out.length === 0) setNote("Couldn't draft questions just now. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function addKept(): Promise<void> {
    if (!chapterKey) return;
    const qs = drafts.filter((_, i) => keep.has(i)).map((d) => d.question);
    onSaved(await saveQuestions(chapterKey, qs, 'worksheet'));
    setDrafts([]);
    setNote(`Added ${qs.length} question${qs.length === 1 ? '' : 's'}. They'll go into your next teacher pack.`);
  }

  const toggle = (i: number): void => setKeep((k) => {
    const next = new Set(k);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    return next;
  });

  return (
    <div className="border-t border-line pt-3">
      <div className="text-xs text-ink mb-1">Teacher helper: draft questions from this chapter, with rubrics and the usual mistakes</div>
      <div className="flex gap-2 items-center flex-wrap">
        <select className="curio-input py-1.5 text-xs" aria-label="How many questions" value={count} onChange={(e) => setCount(Number(e.target.value))}>
          {[4, 6, 8, HELPER_LIMITS.maxCount].map((n) => <option key={n} value={n}>{n} questions</option>)}
        </select>
        <input
          className="curio-input py-1.5 text-xs flex-1 min-w-[160px]"
          placeholder="Focus (optional), e.g. “the steps of the water cycle”"
          aria-label="Question focus"
          maxLength={HELPER_LIMITS.maxFocus}
          value={focus}
          onChange={(e) => setFocus(e.target.value)}
        />
        <button className="curio-btn py-1.5" disabled={busy} onClick={() => void draft()}>{busy ? 'Drafting…' : 'Draft questions'}</button>
      </div>
      {note && <p className="text-xs text-ink-2 mt-1" role="status">{note}</p>}
      {drafts.length > 0 && (
        <div className="mt-2">
          <ol className="flex flex-col gap-1.5">
            {drafts.map((d, i) => (
              <li key={d.question.id} className="text-xs rounded-lg border border-line p-2 flex gap-2">
                <input type="checkbox" className="accent-sage mt-0.5" aria-label={`Keep question ${i + 1}`} checked={keep.has(i)} onChange={() => toggle(i)} />
                <div className="flex-1 min-w-0">
                  <div className="font-medium"><Rendered text={d.question.question} /></div>
                  {d.question.kind === 'mcq' ? (
                    <ul className="mt-0.5">
                      {d.question.choices.map((c, ci) => (
                        <li key={ci} className={ci === d.question.correctIndex ? 'text-sage-deep' : 'text-ink-2'}>{ci === d.question.correctIndex ? '✓ ' : '· '}<Rendered text={c} /></li>
                      ))}
                    </ul>
                  ) : (
                    <div className="text-ink-2 mt-0.5">Rubric: {d.question.rubric}</div>
                  )}
                  {d.commonMistake && <div className="text-amber-ink mt-0.5">Usual mistake: {d.commonMistake}</div>}
                </div>
              </li>
            ))}
          </ol>
          <button className="curio-btn curio-btn-primary mt-2" disabled={keep.size === 0} onClick={() => void addKept()}>
            Add {keep.size} to this chapter's questions
          </button>
        </div>
      )}
    </div>
  );
}
