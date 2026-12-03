import { useEffect, useState } from 'react';
import type { Storyboard } from '@/lib/explain/storyboard';
import { Rendered } from '@/ui/components/Rendered';

const AUTO_MS = 4500;

// Step-through player for a storyboard: one frame at a time, built up with
// Prev/Next or auto-play. Diagrams render through the normal Markdown path
// (Mermaid, sanitized), so no new rendering surface is introduced.
export function StoryPlayer({ story, onClose }: { story: Storyboard; onClose: () => void }): JSX.Element {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const last = story.steps.length - 1;
  const step = story.steps[i]!;

  useEffect(() => {
    if (!playing) return;
    if (i >= last) return setPlaying(false);
    const t = setTimeout(() => setI((n) => n + 1), AUTO_MS);
    return () => clearTimeout(t);
  }, [playing, i, last]);

  const body = [
    step.caption,
    step.math ? `$$${step.math}$$` : '',
    step.diagram ? `\`\`\`mermaid\n${step.diagram}\n\`\`\`` : '',
  ].filter(Boolean).join('\n\n');

  return (
    <div className="curio-card p-4 self-stretch" aria-roledescription="step-by-step explanation">
      <div className="flex items-center gap-2 mb-2">
        <div className="text-sm font-semibold flex-1">{story.title}</div>
        <span className="text-[11px] text-ink-3">Step {i + 1} of {story.steps.length}</span>
        <button className="text-xs text-ink-3 underline" onClick={onClose}>Close</button>
      </div>
      <div className="flex gap-1 mb-3" aria-hidden>
        {story.steps.map((_, k) => <div key={k} className={`h-1 flex-1 rounded-full ${k <= i ? 'bg-sage' : 'bg-line'}`} />)}
      </div>
      <div className="min-h-[120px] text-[15px] leading-relaxed" aria-live="polite">
        <Rendered key={i} text={body} />
      </div>
      <div className="flex gap-2 mt-3">
        <button className="curio-btn py-1 px-3 text-xs" disabled={i === 0} onClick={() => { setPlaying(false); setI(i - 1); }}>‹ Back</button>
        <button className="curio-btn py-1 px-3 text-xs" aria-pressed={playing} onClick={() => setPlaying(!playing)} disabled={i >= last && !playing}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <button className="curio-btn curio-btn-primary py-1 px-3 text-xs ml-auto" disabled={i >= last} onClick={() => { setPlaying(false); setI(i + 1); }}>Next ›</button>
      </div>
    </div>
  );
}
