import { useState } from 'react';
import { useCurio } from '@/state/store';
import type { BankEntry } from '@/lib/bank/bank';
import { buildPack, packFileName, packQuestions, packText, parsePack, PACK_LIMITS, samePackChapter, type TeacherPack } from '@/lib/classroom/pack';
import { moderatedSource } from '@/lib/assessment/source-text';
import { checkTopic } from '@/lib/safety/topic-filter';
import { downloadText } from '@/lib/export/markdown';
import { ClassSummaryPanel } from './ClassSummaryPanel';
import { TeacherHelperPanel } from './TeacherHelperPanel';

// Classroom sharing without a server. Teachers: save this chapter's questions
// as a pack file. Students: open a pack, then practise the teacher's questions
// against their own copy of the chapter; results land in the progress report
// they can print or save as PDF for the teacher.
export function TeacherPackPanel({ entries, onEntries }: { entries: readonly BankEntry[]; onEntries: (e: BankEntry[]) => void }): JSX.Element {
  const { summary, settings, concepts, startCustomQuiz } = useCurio();
  const title = summary?.title ?? 'Chapter';
  const [note, setNote] = useState('');
  const [loaded, setLoaded] = useState<TeacherPack | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function exportPack(): void {
    const pack = buildPack(title, entries.map((e) => e.question), concepts, note, new Date());
    downloadText(packFileName(title), JSON.stringify(pack, null, 2), 'application/json');
    setMessage(`Saved ${pack.questions.length} question${pack.questions.length === 1 ? '' : 's'}. Share the file with your class.`);
  }

  async function openPack(file: File): Promise<void> {
    setMessage(null);
    setLoaded(null);
    if (file.size > PACK_LIMITS.maxBytes) return setMessage('That file is too big to be a Curio teacher pack.');
    setBusy(true);
    try {
      const parsed = parsePack(await file.text());
      if (!parsed.ok) return setMessage(parsed.error);
      // Untrusted content: same gates as a pasted worksheet.
      const text = packText(parsed.pack);
      if (!checkTopic(text, settings.language).allowed) return setMessage("Curio can't use that pack.");
      const verdict = await moderatedSource(text, settings.provider, settings.textModel);
      if (!verdict.ok) return setMessage(verdict.error);
      setLoaded(parsed.pack);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="curio-card p-4 mt-3">
      <div className="text-sm font-medium mb-1">Teacher packs</div>
      <p className="text-xs text-ink-2 mb-3">
        Share questions with a class without any accounts. A pack holds questions only — never the chapter or anyone's answers.
      </p>

      <div className="flex flex-col gap-3">
        <div>
          <div className="text-xs text-ink mb-1">Student: open a pack from your teacher</div>
          <input
            type="file"
            accept=".json,application/json"
            aria-label="Open a teacher pack"
            disabled={busy}
            className="text-xs"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void openPack(f);
              e.target.value = '';
            }}
          />
          {busy && <p className="text-xs text-ink-3 mt-1">Checking the pack…</p>}
          {loaded && (
            <div className="mt-2 rounded-lg bg-sage-tint border border-sage-line p-3 text-sm">
              <div className="font-medium">{loaded.questions.length} questions for “{loaded.chapterTitle}”</div>
              {loaded.note && <p className="text-xs text-ink-2 mt-1 whitespace-pre-wrap">From your teacher: {loaded.note}</p>}
              {!samePackChapter(loaded, title) && (
                <p className="text-xs text-amber-ink mt-1">This pack was made for a different chapter. Open “{loaded.chapterTitle}” first for fair marking.</p>
              )}
              <button className="curio-btn curio-btn-primary mt-2" onClick={() => startCustomQuiz(packQuestions(loaded, concepts), 'worksheet', loaded)}>
                Start the teacher's questions
              </button>
            </div>
          )}
        </div>

        <TeacherHelperPanel onSaved={onEntries} />

        <div className="border-t border-line pt-3">
          <div className="text-xs text-ink mb-1">Teacher: make a pack from this chapter's {Math.min(entries.length, PACK_LIMITS.maxQuestions)} saved questions</div>
          <textarea
            className="curio-input w-full min-h-[48px] text-xs"
            placeholder="Optional message for students (e.g. “Finish by Friday”). Please don't include names."
            maxLength={PACK_LIMITS.maxNote}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button className="curio-btn mt-2" disabled={entries.length === 0} onClick={exportPack}>
            Save teacher pack
          </button>
          {entries.length === 0 && <p className="text-xs text-ink-3 mt-1">Take a quiz or import a worksheet first — those questions go in the pack.</p>}
        </div>

        <ClassSummaryPanel />
      </div>

      {message && <p className="text-xs text-ink-2 mt-2" role="status">{message}</p>}
    </div>
  );
}
