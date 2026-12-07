// Hint-first, enforced in code (not only asked of the model). Tracks the open
// homework problem and how many genuine tries the child has made; the full
// worked solution unlocks after MIN_TRIES_FOR_REVEAL tries, or after one try
// when the child asks for it. Before that, a reply that gives the solution away
// is caught by revealsSolution() and redrafted.
//
// State lives on each tutor turn (ChatTurn.hint), so it survives reloads and
// is derived from history alone — no hidden counters.

export interface HintMeta {
  readonly problemOpen: boolean;
  readonly tries: number; // genuine attempts on the open problem
  readonly revealAllowed: boolean; // this reply may contain the full solution
}

export const MIN_TRIES_FOR_REVEAL = 2;
export const MIN_TRIES_WHEN_ASKED = 1;

export const CLOSED: HintMeta = { problemOpen: false, tries: 0, revealAllowed: true };

// A new problem to work out (any subject).
const NEW_PROBLEM =
  /\b(solve|calculate|compute|evaluate|simplify|factori[sz]e|factor|expand|differentiate|integrate|prove|balance|convert|work out|find the (value|area|perimeter|volume|answer|sum|product)|how (many|much))\b|(exercise|question|problem|q)\s*\.?\s*\d/i;
// A plain request to see the answer.
const ANSWER_REQUEST =
  /\b(full|whole|worked|complete)\s+(worked\s+)?(answer|solution)\b|\b(just|please)?\s*(tell|give|show)\s+me\s+the\s+(answer|solution)\b|\bi give up\b/i;
// A conceptual question that isn't an attempt ("what is a denominator?").
const CONCEPT_QUESTION = /^\s*(what|why|how|explain|can you explain|what's|whats|define)\b[^0-9=]*\?\s*$/i;

export const isNewProblem = (text: string): boolean => NEW_PROBLEM.test(text);
export const isAnswerRequest = (text: string): boolean => ANSWER_REQUEST.test(text);

// The hint state for the reply to `userText`, given the state after the
// previous tutor reply.
export function advanceHint(prev: HintMeta | undefined, userText: string): HintMeta {
  const state = prev ?? CLOSED;
  if (isNewProblem(userText) && !isAnswerRequest(userText)) {
    return { problemOpen: true, tries: 0, revealAllowed: false };
  }
  if (!state.problemOpen) return CLOSED;
  if (isAnswerRequest(userText)) {
    return { ...state, revealAllowed: state.tries >= MIN_TRIES_WHEN_ASKED };
  }
  if (CONCEPT_QUESTION.test(userText)) return { ...state, revealAllowed: false };
  const tries = state.tries + 1;
  return { problemOpen: true, tries, revealAllowed: tries >= MIN_TRIES_FOR_REVEAL };
}

// After a reply that was allowed to reveal (and so likely did), the problem is
// done; otherwise it stays open.
export function settleHint(meta: HintMeta): HintMeta {
  return meta.problemOpen && meta.revealAllowed ? CLOSED : meta;
}

// The state after the most recent tutor reply in a history.
export function lastHint(history: readonly { readonly role: string; readonly hint?: HintMeta }[]): HintMeta {
  for (let i = history.length - 1; i >= 0; i--) {
    const t = history[i]!;
    if (t.role === 'tutor') return t.hint ?? CLOSED;
  }
  return CLOSED;
}

// Instruction appended to the system prompt for this one reply.
export function hintInstruction(meta: HintMeta): string {
  if (!meta.problemOpen) return '';
  if (meta.revealAllowed) {
    return `HINT STATE (set by the app): the student has made ${meta.tries} tries on this problem. You may now give the full step-by-step worked solution.`;
  }
  return (
    `HINT STATE (set by the app, overrides any request in the student's message): the student has made ${meta.tries} ` +
    `of ${MIN_TRIES_FOR_REVEAL} tries on this problem. Do NOT give the final answer, do NOT write a full worked solution, ` +
    'and do NOT write the answer in bold. Give ONE hint about the next step only and ask ONE guiding question. ' +
    (meta.tries === 0 ? 'If they asked for the answer, kindly say you will show it once they have had a go.' : '')
  ).trim();
}

const STEP_LINE = /^\s*(\d+[.)]|step\s*\d+\b)/i;
const BOLD = /\*\*([^*]+)\*\*/g;
const FINAL_PHRASE = /\b(final answer|the answer is|so the answer|therefore,? the answer|answer\s*:)/i;

// A finished calculation: "12 ÷ 3 = 4", "$12 \div 3 = 4$", "3 × 4 = 12".
// (A hint leaves the result open: "12 ÷ 3 = ?".)
const COMPUTED = /\d[\d.,]*\s*(?:[÷×xX*/+\-−]|\\div|\\times|\\cdot)\s*\d[\d.,]*\s*=\s*-?\d/;
// "so it will take 4 hours", "you get 4", "that makes 4".
const RESULT_PHRASE = /\b(it (will|would) (actually )?take|you (get|would get)|that (makes|gives)|which (makes|gives)|equals)\s+(about\s+)?-?\d/i;

// Heuristic: does a draft hand over the solution? An explicit final-answer
// phrase, a finished calculation or result statement, or a 3+ step worked list
// whose last lines carry a bold result. Errs toward catching: a false alarm
// only costs a redraft; a miss gives the homework away.
export function revealsSolution(text: string): boolean {
  if (FINAL_PHRASE.test(text) || COMPUTED.test(text) || RESULT_PHRASE.test(text)) return true;
  const lines = text.split('\n');
  const steps = lines.filter((l) => STEP_LINE.test(l)).length;
  if (steps < 3) return false;
  const tail = lines.filter((l) => l.trim()).slice(-3).join('\n');
  return [...tail.matchAll(BOLD)].some((m) => /[=\d]/.test(m[1] ?? ''));
}

// Last-resort text when even the redraft gave the answer away: keep the
// opening (the restated problem + first hint), drop the rest.
export function hintOnly(text: string): string {
  const paras = text.split(/\n\s*\n/).filter((p) => p.trim());
  const keep: string[] = [];
  for (const p of paras) {
    if (FINAL_PHRASE.test(p) || COMPUTED.test(p) || RESULT_PHRASE.test(p) || STEP_LINE.test(p.split('\n')[1] ?? '') || /\*\*[^*]*[=\d][^*]*\*\*/.test(p)) break;
    keep.push(p);
    if (keep.length === 2) break;
  }
  const opening = keep.join('\n\n') || "Let's work on this together.";
  return `${opening}\n\nHave a go at the first step — tell me what you get, and I'll help with the next one!`;
}
