import { EMBEDDING } from '@/config/constants';

// Which embedding space a chapter's index lives in. Stored with the index:
// queries MUST be embedded by the same model as the chunks (one embedding model
// per index), so the choice is made once at indexing time.
export type EmbedderId = 'bge-small-en' | 'multilingual-minilm' | 'lexical';
export type NeuralEmbedderId = Exclude<EmbedderId, 'lexical'>;

export const EMBEDDER_IDS: readonly EmbedderId[] = ['bge-small-en', 'multilingual-minilm', 'lexical'];

export function isEmbedderId(v: unknown): v is EmbedderId {
  return typeof v === 'string' && (EMBEDDER_IDS as readonly string[]).includes(v);
}

export function modelIdFor(id: NeuralEmbedderId): string {
  return id === 'multilingual-minilm' ? EMBEDDING.multilingualModelId : EMBEDDING.modelId;
}

// Fraction of letters that are not Latin script (Devanagari, Bengali, Tamil…).
export function nonLatinShare(text: string): number {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length === 0) return 0;
  const latin = letters.filter((ch) => /\p{Script=Latin}/u.test(ch)).length;
  return (letters.length - latin) / letters.length;
}

// English model only when both the chapter and the conversation are English:
// a Hindi-speaking child asking about an English chapter needs cross-lingual
// matching too.
export function pickEmbedder(chapterSample: string, language: string): NeuralEmbedderId {
  const lang = language.toLowerCase().split(/[-_]/)[0] ?? 'en';
  if (lang !== 'en') return 'multilingual-minilm';
  return nonLatinShare(chapterSample) > EMBEDDING.nonLatinShare ? 'multilingual-minilm' : 'bge-small-en';
}
