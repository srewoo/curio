import { lexicalEmbed } from './fallback-embed';
import { loadTransformers } from '@/lib/ml/transformers';
import { modelIdFor, type EmbedderId, type NeuralEmbedderId } from './embedder-choice';

// Local embeddings via @xenova/transformers (PRD §6.3, TRD D3/D4). Weights are
// fetched once and cached by the browser, NOT bundled. transformers.js is
// dynamically imported so it stays out of the initial popup bundle.
//
// Two neural models: English (bge-small) and multilingual MiniLM, picked per
// chapter (embedder-choice.ts). Robustness (TRD R1/R8): if a neural model can't
// load or run inside the extension's strict CSP sandbox we fall back to the
// lexical embedder. Every call reports the embedder it ACTUALLY used, so an
// index and its queries always share one embedding space.

type FeatureExtractor = (
  text: string | string[],
  opts: { pooling: 'mean'; normalize: boolean },
) => Promise<{ data: Float32Array; dims: number[] }>;

export type EmbeddingMode = 'unknown' | 'neural' | 'fallback';

const extractors = new Map<NeuralEmbedderId, Promise<FeatureExtractor>>();
const broken = new Set<NeuralEmbedderId>();
let lastMode: EmbeddingMode = 'unknown';

// Mode of the most recent embedding call (UI note: "basic reading mode").
export function getEmbeddingMode(): EmbeddingMode {
  return lastMode;
}

async function loadExtractor(id: NeuralEmbedderId): Promise<FeatureExtractor> {
  const { pipeline } = await loadTransformers();
  const pipe = await pipeline('feature-extraction', modelIdFor(id));
  return pipe as unknown as FeatureExtractor;
}

// Warm up a model (first-run "preparing the reader…" state, D3). Never throws:
// returns the embedder that will actually be used.
export async function warmUpEmbedder(id: EmbedderId = 'bge-small-en'): Promise<EmbedderId> {
  if (id === 'lexical' || broken.has(id)) {
    lastMode = 'fallback';
    return 'lexical';
  }
  try {
    if (!extractors.has(id)) extractors.set(id, loadExtractor(id));
    await extractors.get(id);
    lastMode = 'neural';
    return id;
  } catch (err) {
    console.warn(`[Curio] Embedder ${id} unavailable, using lexical fallback.`, err);
    extractors.delete(id);
    broken.add(id);
    lastMode = 'fallback';
    return 'lexical';
  }
}

export interface Embedded {
  readonly embedder: EmbedderId; // what was actually used
  readonly vectors: Float32Array[];
}

const lexical = (texts: readonly string[]): Embedded => {
  lastMode = 'fallback';
  return { embedder: 'lexical', vectors: texts.map((t) => lexicalEmbed(t)) };
};

// Embed all texts in ONE space. A runtime failure part-way re-embeds the whole
// batch lexically rather than mixing spaces.
export async function embedWith(id: EmbedderId, texts: readonly string[]): Promise<Embedded> {
  const used = await warmUpEmbedder(id);
  if (used === 'lexical') return lexical(texts);
  try {
    const extractor = await extractors.get(used as NeuralEmbedderId)!;
    const vectors: Float32Array[] = [];
    for (const t of texts) {
      const result = await extractor(t, { pooling: 'mean', normalize: true });
      vectors.push(new Float32Array(result.data));
    }
    return { embedder: used, vectors };
  } catch (err) {
    console.warn('[Curio] Neural embedding failed at runtime, switching to fallback.', err);
    broken.add(used as NeuralEmbedderId);
    extractors.delete(used as NeuralEmbedderId);
    return lexical(texts);
  }
}
