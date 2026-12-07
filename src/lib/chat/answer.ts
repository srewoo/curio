import type { Settings } from '@/types/settings';
import type { RetrievedChunk } from '@/types/session';
import type { BrokerError, LlmUsage } from '@/types/messages';
import type { VectorStore } from '@/lib/index/vector-store';
import type { ChatTurn } from '@/types/session';
import { checkTopic } from '@/lib/safety/topic-filter';
import { retrieve } from '@/lib/rag/retriever';
import { generateFollowUps } from '@/lib/rag/retriever';
import { buildChatMessages } from '@/lib/rag/prompt';
import { buildTutorSystemPrompt, buildWebSystemPrompt, type TutorPromptOptions } from '@/lib/safety/system-prompt';
import { needsSecondPass, reviewDraft, REVIEW_UNAVAILABLE_REPLY } from '@/lib/safety/second-pass';
import { callBroker, streamChatText } from '@/lib/llm/client';
import { keepValidCitations } from '@/lib/rag/citations';
import type { ChatRequest, WebSource } from '@/types/messages';
import { hasArithmeticError } from '@/lib/math/verify';
import { advanceHint, CLOSED, hintInstruction, hintOnly, lastHint, revealsSolution, settleHint, type HintMeta } from '@/lib/tutor/hint-gate';

// One full grounded tutor turn (TRD §9). Encapsulates topic filter →
// retrieval + groundedness gate → grounded answer → second-pass safety →
// follow-ups, so the UI store stays thin.

const NOT_IN_CHAPTER = "That's not in this chapter — want me to focus on what is?";
const UNSAFE_REDIRECT = "Let's keep exploring your chapter. What part would you like to understand better?";

// A problem/computation the student wants worked out (any subject). These are
// answered using the chapter's methods even if the exact problem isn't printed
// in it, so the groundedness gate must not hard-refuse them (PRD math/STEM).
const PROBLEM_QUERY =
  /[0-9]\s*[-+×xX*/=^]|[-+×xX*/=^]\s*[0-9]|\\[a-z]+|\$|\b(solve|calculate|compute|evaluate|simplify|factor|expand|derivative|integral|equation|equations|balance|convert|prove|work out|step by step)\b/i;

// `hint` = hint-first state after this reply (hint mode only; see hint-gate.ts).
export type AnswerResult =
  | { readonly kind: 'answer'; readonly text: string; readonly followUps: string[]; readonly retrieved: RetrievedChunk[]; readonly usage: LlmUsage; readonly arithmeticFlag: boolean; readonly hint?: HintMeta }
  // usage is set when a draft was generated and then withheld by the safety review.
  | { readonly kind: 'refusal'; readonly text: string; readonly retrieved: RetrievedChunk[]; readonly usage?: LlmUsage; readonly hint?: HintMeta }
  | { readonly kind: 'web'; readonly text: string; readonly sources: readonly WebSource[]; readonly usage: LlmUsage; readonly searchEntryHtml?: string; readonly hint?: HintMeta }
  | { readonly kind: 'error'; readonly error: BrokerError };

export interface AnswerOptions {
  readonly tutor?: TutorPromptOptions;
  // Live text as it streams. Ignored when the second-pass safety review applies:
  // a young child must never see a draft before it has been reviewed.
  readonly onText?: (soFar: string) => void;
  readonly chapterTitle?: string;
  readonly maxTokens?: number; // shorter replies for young children (kid mode)
}

export async function produceAnswer(
  settings: Settings,
  store: VectorStore,
  history: readonly ChatTurn[],
  userText: string,
  opts: AnswerOptions = {},
): Promise<AnswerResult> {
  // Hint-first gate (hint mode only): state before → after this message.
  const hintMode = opts.tutor?.mode === 'hints';
  const before = hintMode ? lastHint(history) : CLOSED;
  const hint = hintMode ? advanceHint(before, userText) : undefined;
  const locked = hint !== undefined && hint.problemOpen && !hint.revealAllowed;

  const topic = checkTopic(userText, settings.language);
  if (!topic.allowed) return { kind: 'refusal', text: topic.redirect!, retrieved: [], hint: hintMode ? before : undefined };

  const { chunks, grounded } = await retrieve(store, userText);
  // Explanatory questions must be grounded; problem-solving requests — and a
  // child's attempt at an open problem ("is it 12?") — are allowed through
  // (answered via the chapter's methods) even if retrieval is weak.
  if (!grounded && !PROBLEM_QUERY.test(userText) && !hint?.problemOpen) {
    if (settings.webSearch) {
      const web = await answerFromWeb(settings, userText, opts.chapterTitle ?? 'their chapter');
      if (web) return { ...web, hint: hintMode ? before : undefined } as AnswerResult;
    }
    return { kind: 'refusal', text: NOT_IN_CHAPTER, retrieved: chunks, hint: hintMode ? before : undefined };
  }

  const tutorOpts = { ...opts.tutor, hintNote: hint ? hintInstruction(hint) : undefined };
  const req: ChatRequest = {
    kind: 'chat',
    provider: settings.provider,
    model: settings.textModel,
    system: buildTutorSystemPrompt(settings.ageBand, settings.language, tutorOpts),
    messages: buildChatMessages(history, chunks, userText),
    maxTokens: opts.maxTokens ?? 900,
    temperature: 0.3,
  };
  const reviewed = needsSecondPass(settings.ageBand);
  // A locked problem isn't streamed: a draft that gives the answer away must be
  // caught before the child sees it.
  const res = opts.onText && !reviewed && !locked ? await streamChatText(req, opts.onText) : await callBroker(req);
  if (!res.ok) return { kind: 'error', error: res.error };

  let draft = res.text;
  if (locked && revealsSolution(draft)) {
    const redo = await callBroker({
      ...req,
      system: `${req.system}\n\nYOUR PREVIOUS DRAFT GAVE THE ANSWER AWAY. Rewrite it: restate the problem, give ONE hint for the next step, ask ONE question. No final answer.`,
    });
    draft = redo.ok && !revealsSolution(redo.text) ? redo.text : hintOnly(draft);
  }
  let text = keepValidCitations(draft, new Set(chunks.map((c) => c.chunk.page)));
  if (reviewed) {
    const verdict = await reviewDraft(settings.provider, text, settings.textModel);
    // Fail closed: an unreviewed draft is never shown to a young child.
    if (verdict !== 'safe') {
      return { kind: 'refusal', text: verdict === 'unsafe' ? UNSAFE_REDIRECT : REVIEW_UNAVAILABLE_REPLY, retrieved: chunks, usage: res.usage, hint: hintMode ? before : undefined };
    }
  }

  const followUps = await generateFollowUps(settings.provider, settings.textModel, chunks, text);
  // Cross-check any pure-numeric equalities in the answer (TRD: step-solver is
  // still LLM prose, not a symbolic solver). We never rewrite the text — only
  // flag it, since an automatic "fix" could itself be wrong.
  const arithmeticFlag = hasArithmeticError(text);
  return { kind: 'answer', text, followUps, retrieved: chunks, usage: res.usage, arithmeticFlag, hint: hint ? settleHint(hint) : undefined };
}

// Parent-enabled web fallback. Any failure (search disabled for the key, model
// without search support, empty result, unsafe draft) returns null so the
// caller gives the normal "not in this chapter" reply.
async function answerFromWeb(settings: Settings, question: string, chapterTitle: string): Promise<AnswerResult | null> {
  const res = await callBroker({
    kind: 'webSearch',
    provider: settings.provider,
    model: settings.textModel,
    system: buildWebSystemPrompt(settings.ageBand, settings.language, chapterTitle),
    question,
    maxTokens: 700,
  });
  if (!res.ok || !res.text) return null;
  if (needsSecondPass(settings.ageBand) && (await reviewDraft(settings.provider, res.text, settings.textModel)) !== 'safe') return null;
  return { kind: 'web', text: res.text, sources: res.sources ?? [], usage: res.usage, searchEntryHtml: res.searchEntryHtml };
}
