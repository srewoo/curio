import { useState } from 'react';
import { classSummary, parseResults, RESULTS_LIMITS, type ClassSummary } from '@/lib/classroom/results';
import { classSummaryHtml, statusLabel } from '@/lib/classroom/summary-html';
import { printHtml } from '@/lib/export/certificate';

const ERROR_LABEL: Readonly<Record<string, string>> = { forgot: 'forgot it', 'mixed-up': 'mixed it up', 'applied-wrong': 'used it wrong', careless: 'small slip' };
const TONE = { strong: 'text-sage-deep', 'getting-there': 'text-amber-ink', 'needs-help': 'text-red-ink' } as const;

// Teacher: open students' results files → who needs help, which questions the
// class found hardest. Read on this computer only; nothing is saved.
export function ClassSummaryPanel(): JSX.Element {
  const [summary, setSummary] = useState<ClassSummary | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function open(files: FileList): Promise<void> {
    const list = [...files].slice(0, RESULTS_LIMITS.maxFiles);
    const parsed = await Promise.all(list.map(async (f) => (f.size > RESULTS_LIMITS.maxBytes ? null : parseResults(await f.text()))));
    const ok = parsed.filter((r) => r !== null);
    const s = classSummary(ok);
    setSummary(s);
    const bad = list.length - ok.length;
    const notes = [
      files.length > list.length ? `Only the first ${RESULTS_LIMITS.maxFiles} files were read.` : '',
      bad > 0 ? `${bad} file(s) weren't Curio results and were skipped.` : '',
      s && s.skipped > 0 ? `${s.skipped} file(s) were for a different pack and were left out.` : '',
    ].filter(Boolean);
    setNote(s ? notes.join(' ') || null : 'No Curio results files found in that selection.');
  }

  return (
    <div className="border-t border-line pt-3">
      <div className="text-xs text-ink mb-1">Teacher: open your students' results files (select them all at once)</div>
      <input
        type="file"
        multiple
        accept=".json,application/json"
        aria-label="Open students' results files"
        className="text-xs"
        onChange={(e) => {
          if (e.target.files?.length) void open(e.target.files);
          e.target.value = '';
        }}
      />
      {note && <p className="text-xs text-amber-ink mt-1" role="status">{note}</p>}
      {summary && (
        <div className="mt-3">
          <div className="flex items-center mb-2">
            <div className="text-sm font-medium">{summary.chapterTitle} · {summary.students.length} students</div>
            <button className="curio-btn py-1 px-2.5 text-xs ml-auto" onClick={() => printHtml(classSummaryHtml(summary, new Date()))}>Print summary</button>
          </div>
          <table className="w-full text-xs mb-3">
            <thead><tr className="text-left text-ink-3"><th className="py-1">Student</th><th>Score</th><th>Missed</th><th>Status</th></tr></thead>
            <tbody>
              {summary.students.map((s) => (
                <tr key={s.nickname} className="border-t border-line">
                  <td className="py-1">{s.nickname}</td>
                  <td>{s.percent}%</td>
                  <td>{s.missed}</td>
                  <td className={TONE[s.status]}>{statusLabel(s.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-xs font-medium mb-1">Hardest questions first</div>
          <ol className="flex flex-col gap-1.5">
            {summary.questions.map((q) => (
              <li key={q.index} className="text-xs rounded-lg border border-line p-2">
                <div className="flex gap-2"><span className="flex-1">{q.question}</span><b className={q.percentRight < 50 ? 'text-red-ink' : ''}>{q.percentRight}% right</b></div>
                {q.missedBy.length > 0 && (
                  <div className="text-ink-3 mt-0.5">
                    Missed by {q.missedBy.join(', ')}{q.commonError ? ` · usually ${ERROR_LABEL[q.commonError] ?? q.commonError}` : ''}
                  </div>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
