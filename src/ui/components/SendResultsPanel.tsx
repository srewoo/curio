import { useState } from 'react';
import { useCurio } from '@/state/store';
import { buildResults, nicknameError, resultsFileName } from '@/lib/classroom/results';
import { downloadText } from '@/lib/export/markdown';

// After a teacher's pack: save a results file to hand in (nickname + scores and
// why misses missed — never the answers typed).
export function SendResultsPanel(): JSX.Element | null {
  const { quizPack, assessmentResult } = useCurio();
  const [nickname, setNickname] = useState('');
  const [saved, setSaved] = useState(false);
  if (!quizPack || !assessmentResult) return null;
  const error = nickname ? nicknameError(nickname) : null;

  function save(): void {
    if (!quizPack || !assessmentResult || nicknameError(nickname)) return;
    const results = buildResults(quizPack, nickname, assessmentResult.items, new Date());
    downloadText(resultsFileName(nickname, quizPack.chapterTitle), JSON.stringify(results, null, 2), 'application/json');
    setSaved(true);
  }

  return (
    <div className="curio-card p-4 mb-4 bg-sage-tint border-sage-line">
      <div className="text-sm font-medium">Send your results to your teacher</div>
      <p className="text-xs text-ink-2 mt-0.5 mb-2">
        Saves a small file with your nickname and your score on each question — not the answers you typed. Give it to your teacher the way your class shares files.
      </p>
      <div className="flex gap-2 items-center flex-wrap">
        <input
          className="curio-input py-1.5"
          placeholder="Nickname or first name"
          aria-label="Nickname for your teacher"
          maxLength={30}
          value={nickname}
          onChange={(e) => { setNickname(e.target.value); setSaved(false); }}
        />
        <button className="curio-btn curio-btn-primary" disabled={!nickname || error !== null} onClick={save}>Save results file</button>
      </div>
      {error && <p className="text-xs text-amber-ink mt-1">{error}</p>}
      {saved && <p className="text-xs text-sage-deep mt-1" role="status">Saved! Now hand the file to your teacher.</p>}
    </div>
  );
}
