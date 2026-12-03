import { useCallback, useEffect, useRef, useState } from 'react';
import type { Screen } from './store';
import { canGoBack, HOME, popBack, record } from '@/lib/nav/history';

export interface Navigation {
  readonly canGoBack: boolean;
  readonly goBack: () => void;
  readonly goHome: () => void;
}

// Records every screen change (wherever it comes from) so Back works from any
// screen. `onLeave` runs before leaving a screen via Back/Home (e.g. refresh
// mastery after a flashcard review).
export function useNavigation(
  screen: Screen,
  setScreen: (s: Screen) => void,
  hasChapter: () => boolean,
  onLeave: (from: Screen) => void,
): Navigation {
  const [stack, setStack] = useState<Screen[]>([]);
  const lastRef = useRef<Screen>(screen);
  const poppingRef = useRef(false);

  useEffect(() => {
    const from = lastRef.current;
    lastRef.current = screen;
    if (poppingRef.current) {
      poppingRef.current = false;
      return;
    }
    setStack((st) => record(st, from, screen));
  }, [screen]);

  const goBack = useCallback(() => {
    onLeave(screen);
    const { target, rest } = popBack(stack, screen, hasChapter());
    setStack(rest);
    if (target === screen) return; // no change → no effect run to clear the flag
    poppingRef.current = true;
    setScreen(target);
  }, [stack, screen, hasChapter, setScreen, onLeave]);

  const goHome = useCallback(() => {
    if (screen === HOME) return;
    onLeave(screen);
    setScreen(HOME);
  }, [screen, setScreen, onLeave]);

  return { canGoBack: canGoBack(stack, screen, hasChapter()), goBack, goHome };
}
