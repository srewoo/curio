import { useState } from 'react';
import { useCurio } from '@/state/store';
import { Icon } from '@/ui/components/Icon';
import { PathTab } from '@/ui/study/PathTab';
import { ReaderTab } from '@/ui/study/ReaderTab';
import { QuestionsTab } from '@/ui/study/QuestionsTab';
import { LessonTab } from '@/ui/study/LessonTab';

type Tab = 'lesson' | 'path' | 'read' | 'questions';

const TABS: readonly { readonly id: Tab; readonly label: string }[] = [
  { id: 'lesson', label: 'Lesson' },
  { id: 'path', label: 'My path' },
  { id: 'read', label: 'Read' },
  { id: 'questions', label: 'Questions' },
];

// Study tools for the open chapter: guided lesson, learning path, reading mode, and the
// question bank (practice, worksheet import, sample-test practice).
export function Study(): JSX.Element {
  const { summary, backToChat } = useCurio();
  const [tab, setTab] = useState<Tab>('lesson');

  return (
    <div className="flex flex-col min-h-[340px]">
      <div className="flex items-center gap-2 mb-4">
        <div className="w-7 h-7 rounded-lg bg-sage text-sage-ink flex items-center justify-center"><Icon name="book" /></div>
        <div className="text-[15px] font-medium tracking-tight truncate">{summary?.title ?? 'Your chapter'}</div>
        <button className="curio-btn py-1.5 px-3 text-xs ml-auto" onClick={backToChat}>Back to chat</button>
      </div>

      <div role="tablist" aria-label="Study tools" className="flex gap-1 mb-4 border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={`px-3.5 py-2 text-sm -mb-px border-b-2 ${tab === t.id ? 'border-sage text-ink font-medium' : 'border-transparent text-ink-3 hover:text-ink'}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === 'lesson' && <LessonTab />}
        {tab === 'path' && <PathTab />}
        {tab === 'read' && <ReaderTab />}
        {tab === 'questions' && <QuestionsTab />}
      </div>
    </div>
  );
}
