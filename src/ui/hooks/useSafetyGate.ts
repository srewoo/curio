import { useCallback } from 'react';
import { useCurio } from '@/state/store';
import { needsSecondPass, reviewDraft } from '@/lib/safety/second-pass';

// Same second-pass rule as chat answers, for the study tools' generated text
// (translations, word meanings, storyboards): at/below the age gate, show it
// only on an explicit SAFE verdict. Returns true when the text may be shown.
export function useSafetyGate(): (text: string) => Promise<boolean> {
  const { settings } = useCurio();
  return useCallback(
    async (text: string) => !needsSecondPass(settings.ageBand) || (await reviewDraft(settings.provider, text, settings.textModel)) === 'safe',
    [settings.ageBand, settings.provider, settings.textModel],
  );
}
