import { z } from 'zod';
import type { ProviderId } from '@/config/providers';

// Turn each provider's "list models" response into models Curio can actually
// use: chat models that also read images (one model does both in Curio) and
// that Curio's adapter for that provider can call. Pure — unit-tested.

export interface RemoteModel {
  readonly id: string;
  readonly label: string;
  // Only OpenRouter reports prices; others are priced from the built-in
  // catalog by model family (src/config/providers.ts findModel).
  readonly inputPerMTokUsd?: number;
  readonly outputPerMTokUsd?: number;
}

const byLabel = (a: RemoteModel, b: RemoteModel): number => a.label.localeCompare(b.label);

// OpenAI's list has every model type and no capability flags, so families
// are allow-listed: chat models that read images and work over Chat
// Completions. Reasoning models (o1/o3/o4-mini/gpt-5) are included — the
// adapter sends them their own parameters (src/lib/llm/openai-params.ts).
// Excluded: no image input (o1-mini, o1-preview, o3-mini), Responses-API-only
// (-pro, deep-research), code models, and audio/realtime/search/image variants.
const OPENAI_FAMILY = /^(gpt-4o|gpt-4\.1|chatgpt-4o|gpt-5|o1|o3|o4-mini)/;
const OPENAI_EXCLUDE = /(audio|realtime|transcribe|tts|search|instruct|image|^o1-(mini|preview)|^o3-mini|-pro\b|deep-research|codex)/;
const openaiSchema = z.object({ data: z.array(z.object({ id: z.string() })) });

export function parseOpenAi(json: unknown): RemoteModel[] {
  const p = openaiSchema.safeParse(json);
  if (!p.success) return [];
  return p.data.data
    .map((m) => m.id)
    .filter((id) => OPENAI_FAMILY.test(id) && !OPENAI_EXCLUDE.test(id))
    .map((id) => ({ id, label: id }))
    .sort(byLabel);
}

// Every Claude 3+ model reads images and speaks the Messages API.
const anthropicSchema = z.object({ data: z.array(z.object({ id: z.string(), display_name: z.string().optional() })) });

export function parseAnthropic(json: unknown): RemoteModel[] {
  const p = anthropicSchema.safeParse(json);
  if (!p.success) return [];
  return p.data.data
    .filter((m) => m.id.startsWith('claude-') && !/^claude-(2|instant)/.test(m.id))
    .map((m) => ({ id: m.id, label: m.display_name || m.id }));
}

// Gemini reports supported methods; all generateContent Gemini models are multimodal.
const geminiSchema = z.object({
  models: z.array(
    z.object({ name: z.string(), displayName: z.string().optional(), supportedGenerationMethods: z.array(z.string()).default([]) }),
  ).default([]),
});
const GEMINI_EXCLUDE = /(embedding|aqa|imagen|tts|image-generation|native-audio|live|learnlm)/;

export function parseGemini(json: unknown): RemoteModel[] {
  const p = geminiSchema.safeParse(json);
  if (!p.success) return [];
  return p.data.models
    .filter((m) => m.supportedGenerationMethods.includes('generateContent'))
    .map((m) => ({ id: m.name.replace(/^models\//, ''), label: m.displayName || m.name }))
    .filter((m) => m.id.startsWith('gemini-') && !GEMINI_EXCLUDE.test(m.id))
    .sort(byLabel);
}

// OpenRouter reports modalities and per-token prices (USD strings).
const openrouterSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      name: z.string().optional(),
      pricing: z.object({ prompt: z.string(), completion: z.string() }).partial().optional(),
      // Missing output_modalities = text (older entries omit it).
      architecture: z.object({ input_modalities: z.array(z.string()).optional(), output_modalities: z.array(z.string()).optional() }).optional(),
    }),
  ),
});
const perMillion = (s: string | undefined): number | undefined => {
  const n = s === undefined ? NaN : Number(s);
  return Number.isFinite(n) && n >= 0 ? +(n * 1_000_000).toFixed(4) : undefined;
};

export function parseOpenRouter(json: unknown): RemoteModel[] {
  const p = openrouterSchema.safeParse(json);
  if (!p.success) return [];
  return p.data.data
    .filter((m) => (m.architecture?.input_modalities ?? []).includes('image') && (m.architecture?.output_modalities ?? ['text']).includes('text'))
    .map((m) => ({
      id: m.id,
      label: m.name || m.id,
      inputPerMTokUsd: perMillion(m.pricing?.prompt),
      outputPerMTokUsd: perMillion(m.pricing?.completion),
    }))
    .sort(byLabel);
}

export const PARSERS: Readonly<Record<Exclude<ProviderId, 'chrome'>, (json: unknown) => RemoteModel[]>> = {
  openai: parseOpenAi,
  anthropic: parseAnthropic,
  gemini: parseGemini,
  openrouter: parseOpenRouter,
};
