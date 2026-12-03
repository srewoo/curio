import {
  STREAM_PORT,
  type BrokerError,
  type BrokerRequest,
  type BrokerResponse,
  type ChatRequest,
  type LlmUsage,
  type StreamServerMessage,
} from '@/types/messages';
import { runChromeAi } from './chrome-ai';

// Page-side client for every model call (TRD §3). Cloud providers go through
// the service-worker broker so the page never holds the API key; Chrome's
// on-device model runs right here (no key to protect).
//
// This is also the one funnel every call passes through, so the session budget
// is metered here: nothing (quiz, puzzle, reader, storyboard, safety review…)
// can spend without being counted.

export interface LlmMeter {
  readonly blocked: () => boolean; // true once the session budget is used up
  readonly record: (req: BrokerRequest, usage: LlmUsage) => void;
}

let meter: LlmMeter | null = null;

export function setLlmMeter(m: LlmMeter | null): void {
  meter = m;
}

const BUDGET_ERROR: BrokerError = {
  code: 'budget',
  message: "This session's budget is used up. A grown-up can raise it in Settings.",
};

// Key checks and model listing are free, content-less setup calls — never blocked.
const isBlocked = (req: BrokerRequest): boolean =>
  req.kind !== 'validateKey' && req.kind !== 'listModels' && (meter?.blocked() ?? false);

function metered(req: BrokerRequest, res: BrokerResponse): BrokerResponse {
  if (res.ok) meter?.record(req, res.usage);
  return res;
}

export async function callBroker(req: BrokerRequest): Promise<BrokerResponse> {
  if (isBlocked(req)) return { ok: false, error: BUDGET_ERROR };
  if (req.provider === 'chrome') return metered(req, await runChromeAi(req));
  try {
    return metered(req, await chrome.runtime.sendMessage(req));
  } catch {
    return { ok: false, error: { code: 'network', message: 'Extension messaging failed.' } };
  }
}

export interface StreamHandlers {
  onDelta: (text: string) => void;
  onDone: (usage: LlmUsage) => void;
  onError: (error: BrokerError) => void;
}

function streamLocal(req: ChatRequest, handlers: StreamHandlers): () => void {
  let live = true;
  void runChromeAi(req, (d) => live && handlers.onDelta(d)).then((res) => {
    if (!live) return;
    if (res.ok) handlers.onDone(res.usage);
    else handlers.onError(res.error);
  });
  return () => {
    live = false;
  };
}

// Stream a grounded chat answer. Returns a cancel function.
export function streamChat(req: ChatRequest, handlers: StreamHandlers): () => void {
  if (isBlocked(req)) {
    handlers.onError(BUDGET_ERROR);
    return () => undefined;
  }
  const done = (usage: LlmUsage): void => {
    meter?.record(req, usage);
    handlers.onDone(usage);
  };
  if (req.provider === 'chrome') return streamLocal(req, { ...handlers, onDone: done });
  const port = chrome.runtime.connect({ name: STREAM_PORT });
  port.onMessage.addListener((msg: StreamServerMessage) => {
    if (msg.type === 'delta') handlers.onDelta(msg.text);
    else if (msg.type === 'done') {
      done(msg.usage);
      port.disconnect();
    } else {
      handlers.onError(msg.error);
      port.disconnect();
    }
  });
  port.postMessage({ type: 'start', req });
  return () => port.disconnect();
}

// Promise form of streamChat: onText receives the accumulated text so far.
export function streamChatText(req: ChatRequest, onText: (soFar: string) => void): Promise<BrokerResponse> {
  return new Promise((resolve) => {
    let text = '';
    streamChat(req, {
      onDelta: (d) => {
        text += d;
        onText(text);
      },
      onDone: (usage) => resolve({ ok: true, text: text.trim(), usage }),
      onError: (error) => resolve({ ok: false, error }),
    });
  });
}
