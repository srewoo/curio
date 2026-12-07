import { useState } from 'react';
import type { Pace, StudyGoal } from '@/lib/pacing/pacing';
import { paceMessage } from '@/lib/pacing/pacing';
import { dayOf } from '@/lib/rewards/rewards';

const TONE: Readonly<Record<Pace['status'], string>> = {
  done: 'text-sage-deep',
  'on-track': 'text-sage-deep',
  'review-time': 'text-sage-deep',
  'slightly-behind': 'text-amber-ink',
  behind: 'text-red-ink',
  'exam-passed': 'text-ink-2',
};

// "Test coming up?" — set a date; shows whether learning is on pace for it.
export function PaceCard({ goal, pace, onSet, onClear }: {
  goal: StudyGoal | null;
  pace: Pace | null;
  onSet: (day: string) => Promise<void>;
  onClear: () => Promise<void>;
}): JSX.Element {
  const [editing, setEditing] = useState(false);
  const [day, setDay] = useState(goal?.examDate ?? '');
  const today = dayOf(new Date());

  if (!goal || editing) {
    return (
      <div className="curio-card p-3.5 mb-3 flex items-center gap-2 flex-wrap">
        <span className="text-sm flex-1 min-w-[180px]">📅 Test coming up? Set the date and Curio will plan the pace.</span>
        <input type="date" className="curio-input py-1.5" aria-label="Test date" min={today} value={day} onChange={(e) => setDay(e.target.value)} />
        <button className="curio-btn py-1.5" disabled={!day || day < today} onClick={() => void onSet(day).then(() => setEditing(false))}>Save</button>
        {editing && <button className="curio-btn py-1.5" onClick={() => setEditing(false)}>Cancel</button>}
      </div>
    );
  }
  return (
    <div className="curio-card p-3.5 mb-3" role="status">
      <div className="flex items-center gap-2">
        <span className="text-[11px] text-ink-3 uppercase tracking-wide">Test on {new Date(`${goal.examDate}T12:00:00`).toLocaleDateString()}</span>
        <button className="ml-auto text-xs text-ink-3 underline" onClick={() => { setDay(goal.examDate); setEditing(true); }}>Change</button>
        <button className="text-xs text-ink-3 underline" onClick={() => void onClear()}>Remove</button>
      </div>
      {pace && <p className={`text-sm mt-1 ${TONE[pace.status]}`}>{paceMessage(pace)}</p>}
    </div>
  );
}
