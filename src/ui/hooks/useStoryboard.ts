import { useCallback, useState } from 'react';
import { useCurio } from '@/state/store';
import type { ChatTurn } from '@/types/session';
import { buildStoryboard, storyboardText, type Storyboard } from '@/lib/explain/storyboard';
import { loadMermaid } from '@/lib/render/mermaid';
import { useSafetyGate } from './useSafetyGate';

// Local stand-in for DeepTutor's visual reviewer: a diagram passes only if
// Mermaid can actually parse it.
async function mermaidParses(source: string): Promise<boolean> {
  try {
    const m = await loadMermaid();
    await m.parse(source);
    return true;
  } catch {
    return false;
  }
}

export interface StoryboardState {
  readonly story: Storyboard | null;
  readonly forTurn: string | null;
  readonly busy: boolean;
  readonly error: string | null;
  readonly make: (question: ChatTurn, answer: ChatTurn) => Promise<void>;
  readonly close: () => void;
}

export function useStoryboard(): StoryboardState {
  const { settings, vectorStore } = useCurio();
  const gate = useSafetyGate();
  const [story, setStory] = useState<Storyboard | null>(null);
  const [forTurn, setForTurn] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const make = useCallback(
    async (question: ChatTurn, answer: ChatTurn) => {
      setBusy(true);
      setError(null);
      setStory(null);
      setForTurn(answer.id);
      try {
        const chunks = vectorStore()?.byIds(answer.groundedChunkIds) ?? [];
        const sb = await buildStoryboard({
          provider: settings.provider,
          model: settings.textModel,
          age: settings.ageBand,
          question: question.text,
          answer: answer.text,
          retrieved: chunks.map((chunk) => ({ chunk, score: 1 })),
          validate: mermaidParses,
        });
        if (sb && (await gate(storyboardText(sb)))) setStory(sb);
        else {
          setError("Couldn't make a step-by-step version of that one.");
          setForTurn(null); // bring the button back so the child can retry
        }
      } finally {
        setBusy(false);
      }
    },
    [settings.provider, settings.textModel, settings.ageBand, vectorStore, gate],
  );

  const close = useCallback(() => {
    setStory(null);
    setForTurn(null);
    setError(null);
  }, []);

  return { story, forTurn, busy, error, make, close };
}
