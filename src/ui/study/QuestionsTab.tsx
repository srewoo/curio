import { useEffect, useState } from 'react';
import { useCurio } from '@/state/store';
import { loadBank, removeBankEntry, saveQuestions } from '@/lib/bank/store';
import { practiceSet, type BankEntry } from '@/lib/bank/bank';
import { bankStats } from '@/lib/bank/stats';
import { importWorksheet, mimicQuestions } from '@/lib/assessment/from-source';
import { moderatedSource, readSourceFile, type SourceText } from '@/lib/assessment/source-text';
import { Rendered } from '@/ui/components/Rendered';
import { TeacherPackPanel } from './TeacherPackPanel';

type Mode = 'worksheet' | 'mimic';

const ERROR_LABEL: Readonly<Record<string, string>> = {
  forgot: 'Forgot', 'mixed-up': 'Mixed up', 'applied-wrong': 'Used it wrong', careless: 'Small slip',
};

// Question bank for this chapter: what keeps going wrong, a practice quiz from
// missed questions (no AI call), and two ways to add questions from a document.
export function QuestionsTab(): JSX.Element {
  const { chapterKey, settings, concepts, vectorStore, startCustomQuiz } = useCurio();
  const [entries, setEntries] = useState<BankEntry[]>([]);
  const [mode, setMode] = useState<Mode | null>(null);
  const [pasted, setPasted] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (chapterKey) void loadBank(chapterKey).then(setEntries);
  }, [chapterKey]);

  if (!chapterKey) return <p className="text-sm text-ink-2">Open a chapter to see its questions.</p>;
  const stats = bankStats(entries);

  async function readSource(): Promise<SourceText> {
    const models = { provider: settings.provider, textModel: settings.textModel, visionModel: settings.visionModel };
    return file ? readSourceFile(file, models) : moderatedSource(pasted, settings.provider, settings.textModel);
  }

  async function run(which: Mode): Promise<void> {
    const store = vectorStore();
    if (!store || !chapterKey) return;
    setBusy(true);
    setNote(null);
    try {
      const src = await readSource();
      if (!src.ok) return setNote(src.error);
      const args = { provider: settings.provider, model: settings.textModel, age: settings.ageBand, sourceText: src.text, chunks: store.sample(12), concepts };
      const qs = which === 'worksheet' ? await importWorksheet(args) : await mimicQuestions(args, 5);
      if (qs.length === 0) return setNote(which === 'worksheet' ? 'None of those questions are answered in this chapter.' : "Couldn't write practice questions from that. Try another file.");
      setEntries(await saveQuestions(chapterKey, qs, which));
      startCustomQuiz(qs, which);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="curio-card p-4 mb-3">
        <div className="grid grid-cols-4 gap-2 text-center mb-3">
          <Stat label="Questions" value={stats.total} />
          <Stat label="Tried" value={stats.attempted} />
          <Stat label="Right" value={stats.accuracy === null ? '—' : `${Math.round(stats.accuracy * 100)}%`} />
          <Stat label="To fix" value={stats.missedNow} />
        </div>
        {Object.keys(stats.errorKinds).length > 0 && (
          <p className="text-xs text-ink-2 mb-3">
            Why answers missed:{' '}
            {Object.entries(stats.errorKinds).map(([k, n]) => `${ERROR_LABEL[k] ?? k} ×${n}`).join(' · ')}
          </p>
        )}
        <button className="curio-btn curio-btn-primary" disabled={entries.length === 0} onClick={() => startCustomQuiz(practiceSet(entries, 5), 'quiz')}>
          {stats.missedNow > 0 ? `Practise ${Math.min(stats.missedNow, 5)} missed question${stats.missedNow === 1 ? '' : 's'}` : 'Practise from my questions'}
        </button>
      </div>

      {stats.mostMissed.length > 0 && (
        <div className="curio-card p-4 mb-3">
          <div className="text-[11px] text-ink-3 uppercase tracking-wide mb-2">Keeps going wrong</div>
          <ul className="flex flex-col gap-2">
            {stats.mostMissed.map((m) => (
              <li key={m.id} className="text-sm flex gap-2 items-start">
                <span className="flex-1"><Rendered text={m.question} /></span>
                <span className="text-xs text-amber-ink whitespace-nowrap">missed {m.misses}/{m.tries}</span>
                <button className="text-xs text-ink-3 underline" onClick={() => void removeBankEntry(chapterKey, m.id).then(setEntries)}>remove</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="curio-card p-4">
        <div className="text-sm font-medium mb-1">Add questions from a document</div>
        <div className="flex gap-2 mb-3">
          <button className={`curio-pill ${mode === 'worksheet' ? 'bg-sage-tint' : ''}`} onClick={() => setMode('worksheet')}>Teacher's worksheet</button>
          <button className={`curio-pill ${mode === 'mimic' ? 'bg-sage-tint' : ''}`} onClick={() => setMode('mimic')}>Practise like a past test</button>
        </div>
        {mode && (
          <>
            <p className="text-xs text-ink-2 mb-2">
              {mode === 'worksheet'
                ? "Curio keeps the worksheet's questions that this chapter answers, and checks your answers against the chapter."
                : 'Curio studies the style of a past test and writes 5 NEW questions like it, all answered by this chapter.'}
            </p>
            <input type="file" accept="image/*,.pdf,.docx,.txt" className="text-xs mb-2 block" onChange={(e) => setFile(e.target.files?.[0] ?? null)} aria-label="Worksheet or test file" />
            {!file && (
              <textarea className="curio-input w-full h-24 text-sm" placeholder="…or paste the questions here" value={pasted} onChange={(e) => setPasted(e.target.value)} aria-label="Pasted questions" />
            )}
            <button className="curio-btn curio-btn-primary mt-2" disabled={busy || (!file && pasted.trim().length < 20)} onClick={() => void run(mode)}>
              {busy ? 'Working…' : mode === 'worksheet' ? 'Import and practise' : 'Write my practice test'}
            </button>
          </>
        )}
        {note && <p className="text-xs text-amber-ink mt-2" role="status">{note}</p>}
      </div>
      <TeacherPackPanel entries={entries} onEntries={setEntries} />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }): JSX.Element {
  return (
    <div>
      <div className="text-lg font-bold tracking-tight text-ink">{value}</div>
      <div className="text-[11px] text-ink-3">{label}</div>
    </div>
  );
}
