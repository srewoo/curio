import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BrokerResponse } from '@/types/messages';

const callBroker = vi.fn<(req: { messages: { content: string }[] }) => Promise<BrokerResponse>>();
vi.mock('@/lib/llm/client', () => ({ callBroker: (req: never) => callBroker(req) }));

const { buildStoryboard, frameProblems, storyboardText } = await import('./storyboard');

const ok = (body: unknown): BrokerResponse => ({ ok: true, text: JSON.stringify(body), usage: { inputTokens: 1, outputTokens: 1 } });
const validate = async (src: string): Promise<boolean> => !src.includes('BROKEN');
const args = { provider: 'anthropic' as const, model: 'm', age: 9, question: 'q', answer: 'a', retrieved: [], validate };

const good = {
  title: 'Six sevens',
  steps: [
    { caption: 'Start with 6 groups of 7.', diagram: 'flowchart LR\n A["6 groups"]' },
    { caption: 'Add them up.', math: '6 \\times 7 = 42' },
  ],
};

describe('frameProblems', () => {
  it('flags unparseable diagrams and wrong arithmetic', async () => {
    expect(await frameProblems({ caption: 'ok', diagram: 'BROKEN' }, validate)).toEqual(['its Mermaid diagram does not parse']);
    expect(await frameProblems({ caption: 'x', math: '6 \\times 7 = 43' }, validate)).toEqual(['a calculation is wrong']);
    expect(await frameProblems({ caption: 'So $2 + 2 = 4$.' }, validate)).toEqual([]);
  });
});

describe('buildStoryboard', () => {
  beforeEach(() => callBroker.mockReset());

  it('accepts a clean storyboard in one call', async () => {
    callBroker.mockResolvedValue(ok(good));
    expect(await buildStoryboard(args)).toEqual(good);
    expect(callBroker).toHaveBeenCalledTimes(1);
  });

  it('redrafts once with the problems listed, and uses the fixed version', async () => {
    const bad = { ...good, steps: [{ caption: 'c', diagram: 'BROKEN' }, good.steps[1]] };
    callBroker.mockResolvedValueOnce(ok(bad)).mockResolvedValueOnce(ok(good));
    expect(await buildStoryboard(args)).toEqual(good);
    expect(callBroker.mock.calls[1]![0].messages[0]!.content).toMatch(/Frame 1: its Mermaid diagram does not parse/);
  });

  it('after a failed redraft, drops broken diagrams and wrong-maths frames', async () => {
    const bad = {
      title: 't',
      steps: [
        { caption: 'one', diagram: 'BROKEN' },
        { caption: 'two', math: '6 \\times 7 = 43' },
        { caption: 'three' },
      ],
    };
    callBroker.mockResolvedValue(ok(bad));
    const sb = await buildStoryboard(args);
    expect(sb?.steps).toEqual([{ caption: 'one', math: undefined }, { caption: 'three' }]);
  });

  it('returns null when too little survives or the model fails', async () => {
    callBroker.mockResolvedValue(ok({ title: 't', steps: [{ caption: 'a', math: '1 + 1 = 3' }, { caption: 'b' }] }));
    expect(await buildStoryboard(args)).toBeNull();
    callBroker.mockResolvedValue({ ok: false, error: { code: 'server', message: 'x' } });
    expect(await buildStoryboard(args)).toBeNull();
  });
});

describe('storyboardText', () => {
  it('includes captions, maths and diagrams for review', () => {
    const t = storyboardText(good);
    expect(t).toContain('Six sevens');
    expect(t).toContain('6 \\times 7 = 42');
    expect(t).toContain('A["6 groups"]');
  });
});
