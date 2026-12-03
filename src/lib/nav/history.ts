import type { Screen } from '@/state/store';

// Back/Home navigation. Curio switches screens in many places, so instead of
// threading "where did I come from" through each one, every screen change is
// recorded here and Back pops to the most recent screen that still makes sense.

export const HOME: Screen = 'upload';
const MAX_DEPTH = 20;

// Never returned to: setup, imports in flight, and a quiz once you've left it
// (its answers are gone; going "back" would show a blank or stale quiz).
const NOT_RECORDED: ReadonlySet<Screen> = new Set<Screen>(['loading', 'onboarding', 'ingesting', 'assessment', 'chapters']);

// Only meaningful while a chapter is open.
const NEEDS_CHAPTER: ReadonlySet<Screen> = new Set<Screen>(['chat', 'study', 'results']);

// No Back/Home while there is nowhere safe to go (setup) or leaving would
// break work in progress (an import).
export const showsNav = (s: Screen): boolean => s !== 'loading' && s !== 'onboarding' && s !== 'ingesting';

export function record(stack: readonly Screen[], from: Screen, to: Screen): Screen[] {
  if (from === to || NOT_RECORDED.has(from)) return [...stack];
  const next = stack[stack.length - 1] === from ? [...stack] : [...stack, from];
  return next.slice(-MAX_DEPTH);
}

export function isReachable(s: Screen, hasChapter: boolean): boolean {
  return !NOT_RECORDED.has(s) && (hasChapter || !NEEDS_CHAPTER.has(s));
}

// Pop to the latest reachable screen that isn't where we are now; Home if none.
export function popBack(
  stack: readonly Screen[],
  current: Screen,
  hasChapter: boolean,
): { readonly target: Screen; readonly rest: Screen[] } {
  const rest = [...stack];
  while (rest.length > 0) {
    const s = rest.pop()!;
    if (s !== current && isReachable(s, hasChapter)) return { target: s, rest };
  }
  return { target: HOME, rest };
}

export function canGoBack(stack: readonly Screen[], current: Screen, hasChapter: boolean): boolean {
  return stack.some((s) => s !== current && isReachable(s, hasChapter)) || current !== HOME;
}
