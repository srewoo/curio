import { describe, expect, it } from 'vitest';
import { parseAnthropic, parseGemini, parseOpenAi, parseOpenRouter } from './parse';

describe('parseOpenAi', () => {
  it('keeps image-reading chat models, including reasoning models', () => {
    const ids = [
      'gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'gpt-4.1-mini', 'chatgpt-4o-latest',
      'o1', 'o3', 'o3-2025-04-16', 'o4-mini', 'gpt-5', 'gpt-5-mini', 'gpt-5-nano', 'gpt-5-chat-latest',
      // excluded:
      'gpt-4o-audio-preview', 'gpt-4o-realtime-preview', 'gpt-4o-mini-transcribe', 'gpt-4o-mini-tts', 'gpt-4o-search-preview',
      'o1-mini', 'o1-preview', 'o3-mini', 'o1-pro', 'o3-pro', 'gpt-5-pro', 'o4-mini-deep-research', 'gpt-5-codex',
      'text-embedding-3-small', 'dall-e-3', 'whisper-1', 'gpt-3.5-turbo-instruct', 'gpt-image-1',
    ];
    expect(parseOpenAi({ data: ids.map((id) => ({ id, object: 'model' })) }).map((m) => m.id)).toEqual([
      'chatgpt-4o-latest', 'gpt-4.1', 'gpt-4.1-mini', 'gpt-4o', 'gpt-4o-mini',
      'gpt-5', 'gpt-5-chat-latest', 'gpt-5-mini', 'gpt-5-nano', 'o1', 'o3', 'o3-2025-04-16', 'o4-mini',
    ]);
  });
  it('returns [] for a malformed body', () => {
    expect(parseOpenAi({ nope: 1 })).toEqual([]);
  });
});

describe('parseAnthropic', () => {
  it('uses display names and drops legacy models', () => {
    const out = parseAnthropic({ data: [
      { id: 'claude-sonnet-5', display_name: 'Claude Sonnet 5' },
      { id: 'claude-haiku-4-5-20251001', display_name: 'Claude Haiku 4.5' },
      { id: 'claude-2.1' },
    ] });
    expect(out).toEqual([
      { id: 'claude-sonnet-5', label: 'Claude Sonnet 5' },
      { id: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5' },
    ]);
  });
});

describe('parseGemini', () => {
  it('keeps generateContent Gemini models and strips the "models/" prefix', () => {
    const m = (name: string, methods = ['generateContent']) => ({ name: `models/${name}`, displayName: name, supportedGenerationMethods: methods });
    const out = parseGemini({ models: [
      m('gemini-2.5-pro'), m('gemini-2.5-flash'), m('text-embedding-004', ['embedContent']), m('gemini-embedding-001'),
      m('imagen-3.0-generate-002', ['predict']), m('gemini-2.5-flash-preview-tts'), m('aqa'),
    ] });
    expect(out.map((x) => x.id)).toEqual(['gemini-2.5-flash', 'gemini-2.5-pro']);
  });
});

describe('parseOpenRouter', () => {
  it('keeps image-reading text models with per-million prices', () => {
    const out = parseOpenRouter({ data: [
      { id: 'openai/gpt-4o', name: 'GPT-4o', pricing: { prompt: '0.0000025', completion: '0.00001' }, architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] } },
      { id: 'meta/llama-text', name: 'Llama', pricing: { prompt: '0.0000001', completion: '0.0000001' }, architecture: { input_modalities: ['text'], output_modalities: ['text'] } },
      { id: 'x/variable', name: 'Variable', pricing: { prompt: '-1', completion: '-1' }, architecture: { input_modalities: ['image', 'text'] } },
    ] });
    expect(out).toEqual([
      { id: 'openai/gpt-4o', label: 'GPT-4o', inputPerMTokUsd: 2.5, outputPerMTokUsd: 10 },
      { id: 'x/variable', label: 'Variable', inputPerMTokUsd: undefined, outputPerMTokUsd: undefined },
    ]);
  });
});
