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

export type AnswerResult =
  | { readonly kind: 'answer'; readonly text: string; readonly followUps: string[]; readonly retrieved: RetrievedChunk[]; readonly usage: LlmUsage; readonly arithmeticFlag: boolean }
  // usage is set when a draft was generated and then withheld by the safety review.
  | { readonly kind: 'refusal'; readonly text: string; readonly retrieved: RetrievedChunk[]; readonly usage?: LlmUsage }
  | { readonly kind: 'web'; readonly text: string; readonly sources: readonly WebSource[]; readonly usage: LlmUsage; readonly searchEntryHtml?: string }
  | { readonly kind: 'error'; readonly error: BrokerError };

export interface AnswerOptions {
  readonly tutor?: TutorPromptOptions;
  // Live text as it streams. Ignored when the second-pass safety review applies:
  // a young child must never see a draft before it has been reviewed.
  readonly onText?: (soFar: string) => void;
  readonly chapterTitle?: string;
}

export async function produceAnswer(
  settings: Settings,
  store: VectorStore,
  history: readonly ChatTurn[],
  userText: string,
  opts: AnswerOptions = {},
): Promise<AnswerResult> {
  const topic = checkTopic(userText, settings.language);
  if (!topic.allowed) return { kind: 'refusal', text: topic.redirect!, retrieved: [] };

  const { chunks, grounded } = await retrieve(store, userText);
  // Explanatory questions must be grounded; problem-solving requests are allowed
  // through (answered via the chapter's methods) even if retrieval is weak.
  if (!grounded && !PROBLEM_QUERY.test(userText)) {
    if (settings.webSearch) {
      const web = await answerFromWeb(settings, userText, opts.chapterTitle ?? 'their chapter');
      if (web) return web;
    }
    return { kind: 'refusal', text: NOT_IN_CHAPTER, retrieved: chunks };
  }

  const req: ChatRequest = {
    kind: 'chat',
    provider: settings.provider,
    model: settings.textModel,
    system: buildTutorSystemPrompt(settings.ageBand, settings.language, opts.tutor),
    messages: buildChatMessages(history, chunks, userText),
    maxTokens: 900,
    temperature: 0.3,
  };
  const reviewed = needsSecondPass(settings.ageBand);
  const res = opts.onText && !reviewed ? await streamChatText(req, opts.onText) : await callBroker(req);
  if (!res.ok) return { kind: 'error', error: res.error };

  let text = keepValidCitations(res.text, new Set(chunks.map((c) => c.chunk.page)));
  if (reviewed) {
    const verdict = await reviewDraft(settings.provider, text);
    // Fail closed: an unreviewed draft is never shown to a young child.
    if (verdict !== 'safe') {
      return { kind: 'refusal', text: verdict === 'unsafe' ? UNSAFE_REDIRECT : REVIEW_UNAVAILABLE_REPLY, retrieved: chunks, usage: res.usage };
    }
  }

  const followUps = await generateFollowUps(settings.provider, settings.textModel, chunks, text);
  // Cross-check any pure-numeric equalities in the answer (TRD: step-solver is
  // still LLM prose, not a symbolic solver). We never rewrite the text — only
  // flag it, since an automatic "fix" could itself be wrong.
  const arithmeticFlag = hasArithmeticError(text);
  return { kind: 'answer', text, followUps, retrieved: chunks, usage: res.usage, arithmeticFlag };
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
  if (needsSecondPass(settings.ageBand) && (await reviewDraft(settings.provider, res.text)) !== 'safe') return null;
  return { kind: 'web', text: res.text, sources: res.sources ?? [], usage: res.usage, searchEntryHtml: res.searchEntryHtml };
}
