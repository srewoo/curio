import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BrokerRequest } from '@/types/messages';

const runChromeAi = vi.fn();
vi.mock('./chrome-ai', () => ({ runChromeAi: (...a: unknown[]) => runChromeAi(...a) }));
const sendMessage = vi.fn();
(globalThis as { chrome?: unknown }).chrome = { runtime: { sendMessage: (r: unknown) => sendMessage(r) } };

const { callBroker, setLlmMeter } = await import('./client');
const usage = { inputTokens: 10, outputTokens: 5 };
const chat: BrokerRequest = { kind: 'chat', provider: 'anthropic', model: 'm', system: 's', messages: [] };

describe('callBroker metering', () => {
  const record = vi.fn();
  let blocked = false;
  beforeEach(() => {
    blocked = false;
    record.mockReset();
    sendMessage.mockReset();
    runChromeAi.mockReset();
    setLlmMeter({ blocked: () => blocked, record });
  });
  afterEach(() => setLlmMeter(null));

  it('records every successful call', async () => {
    sendMessage.mockResolvedValue({ ok: true, text: 'x', usage });
    await callBroker(chat);
    expect(record).toHaveBeenCalledWith(chat, usage);
  });

  it('does not record failures', async () => {
    sendMessage.mockResolvedValue({ ok: false, error: { code: 'server', message: 'x' } });
    await callBroker(chat);
    expect(record).not.toHaveBeenCalled();
  });

  it('blocks calls once the budget is used up, except key checks', async () => {
    blocked = true;
    const res = await callBroker(chat);
    expect(res.ok ? '' : res.error.code).toBe('budget');
    expect(sendMessage).not.toHaveBeenCalled();
    sendMessage.mockResolvedValue({ ok: true, text: '', usage });
    expect((await callBroker({ kind: 'validateKey', provider: 'anthropic', model: 'm' })).ok).toBe(true);
  });

  it('routes the on-device provider locally, never to the service worker', async () => {
    runChromeAi.mockResolvedValue({ ok: true, text: 'local', usage });
    const req: BrokerRequest = { ...chat, provider: 'chrome' } as BrokerRequest;
    expect(await callBroker(req)).toMatchObject({ ok: true, text: 'local' });
    expect(sendMessage).not.toHaveBeenCalled();
    expect(record).toHaveBeenCalledWith(req, usage);
  });
});
