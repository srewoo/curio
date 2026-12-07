// Central tuning constants. Values that the PRD/TRD flag as "tuned, not
// user-facing" live here (e.g. groundedness threshold, top-k) — TRD §17 O4.

export const INGEST_LIMITS = {
  maxFiles: 10, // PRD §6.2
  // Books (PDF/EPUB) and recordings are large; text-layer PDFs and EPUBs cost
  // no vision calls, so size is bounded by memory, not spend.
  maxTotalBytes: 200 * 1024 * 1024,
  // Scanned (image) pages each cost a vision call — cap per extraction run.
  maxVisionPages: 60,
  maxPages: 2000,
  // Below this many chars a PDF page's text layer is treated as a scan.
  pdfTextMinChars: 200,
  acceptedExtensions: [
    'jpg', 'jpeg', 'png', 'webp', 'pdf', 'docx', 'txt', 'epub',
    'mp4', 'webm', 'mov', 'm4v', 'mp3', 'm4a', 'wav', 'ogg', 'oga', 'aac',
  ] as const,
  acceptedMimePrefixes: ['image/'] as const,
} as const;

// "Learn the whole book": one index across every chapter. Bounded so on-device
// embedding stays a few minutes and the saved session stays reasonable.
export const WHOLE_BOOK = {
  maxPages: 400,
} as const;

export const CHUNKING = {
  targetTokens: 500, // PRD §6.3
  overlapTokens: 50,
  // Rough chars-per-token heuristic for the local chunker (no tokenizer dep).
  charsPerToken: 4,
} as const;

export const RETRIEVAL = {
  topK: 5, // TRD §17 O4 — tuned
  // Below this max cosine similarity we treat the query as "not in this
  // chapter" and refuse rather than answer (PRD §6.4, §6.7).
  groundednessThreshold: 0.35, // TRD §17 O4 — tuned on eval set
  // Lexical fallback embedder (no neural model). Its scores don't separate
  // in-chapter from off-topic questions (eval/: off-topic tops 0.18–0.34, real
  // ones from 0.14; best cut differs per chapter), so any cut that rejects
  // off-topic questions also refuses real ones. Keep a near-zero-overlap floor
  // only and let the tutor's own grounding rule decline off-topic questions.
  // Eval: keeps 100% of in-chapter questions (accuracy 0.493 → 0.881).
  lexicalGroundednessThreshold: 0.12,
  // Multilingual MiniLM (non-English chapters / reply languages). Measured on
  // a Hindi + English water-cycle chapter (live test, 2026-12-07): off-chapter
  // questions top out at 0.02–0.12 (0.26–0.31 for an off-chapter SCIENCE term),
  // in-chapter ones at 0.46–0.72. Rare technical words the model doesn't know
  // score low even when present (संघनन: 0.12) — the lexical rescue in
  // src/lib/rag/hybrid.ts grounds those. Small sample; widen with Indic evals.
  multilingualGroundednessThreshold: 0.35,
} as const;

export const PUZZLE = {
  everyNTurns: 5, // PRD §6.5 (configurability is TRD §17 O7)
} as const;

export const SAFETY = {
  // Second-pass safety check applies at/below this age (PRD §6.7, TRD D6).
  secondPassAgeGate: 10,
} as const;

// On-device transcription for video/audio inputs (src/lib/ingest/transcribe.ts).
export const MEDIA = {
  maxMinutes: 45,
  sampleRate: 16_000,
  chunkSec: 30,
  strideSec: 5,
  englishModel: 'Xenova/whisper-tiny.en',
  multilingualModel: 'Xenova/whisper-tiny',
} as const;

export const WEB_SEARCH = {
  maxSearches: 2, // per answer — bounds cost and latency
  maxSources: 5,
  // Rough per-answer search fee (providers charge ~$0.01–0.03 per search on
  // top of tokens) so web answers count against the session budget.
  feeEstimateUsd: 0.02,
} as const;

export const RETRY = {
  maxAttempts: 4,
  baseDelayMs: 500,
  maxDelayMs: 8000,
} as const;

export const COST = {
  defaultSessionBudgetUsd: 1.0, // TRD §17 O6 — provisional default
  warnAtFraction: 0.8,
} as const;

// Low text yield from vision extraction => likely a blurry/blank page (PRD §6.9).
export const LOW_TEXT_YIELD_CHARS = 40;

export const EMBEDDING = {
  // Default model for English chapters; final pick is TRD §17 O1.
  modelId: 'Xenova/bge-small-en-v1.5',
  // Chapters in another script, or a non-English reply language. 50+ languages
  // incl. Hindi, Bengali, Telugu, Marathi, Tamil; same 384 dims. ~118 MB one-time
  // download (quantized), so it is only fetched when actually needed.
  multilingualModelId: 'Xenova/paraphrase-multilingual-MiniLM-L12-v2',
  dimensions: 384,
  // Share of letters outside Latin script above which a chapter counts as
  // non-English for embedder choice.
  nonLatinShare: 0.15,
} as const;
