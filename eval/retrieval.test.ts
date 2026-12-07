import { describe, expect, it } from 'vitest';
import { RETRIEVAL } from '@/config/constants';
import { groundednessThreshold } from '@/lib/rag/retriever';
import type { VectorStore } from '@/lib/index/vector-store';
import { GOLDEN, type GoldenItem } from './golden';
import type { ChapterId } from './fixtures';
import { buildStore, firstHitRank, search } from './harness';

interface Row {
  readonly item: GoldenItem;
  readonly rank: number | null;
  readonly top: number;
}

const stores = new Map<ChapterId, VectorStore>();
function storeFor(ch: ChapterId): VectorStore {
  let s = stores.get(ch);
  if (!s) {
    s = buildStore(ch);
    stores.set(ch, s);
  }
  return s;
}

function run(items: readonly GoldenItem[]): Row[] {
  return items.map((item) => {
    const hits = search(storeFor(item.chapter), item.question, RETRIEVAL.topK);
    return { item, rank: firstHitRank(hits, item.pages), top: hits[0]?.score ?? 0 };
  });
}

const recallAt = (rows: readonly Row[], k: number): number =>
  rows.filter((r) => r.rank !== null && r.rank <= k).length / (rows.length || 1);
const mrr = (rows: readonly Row[]): number =>
  rows.reduce((s, r) => s + (r.rank ? 1 / r.rank : 0), 0) / (rows.length || 1);

function groundedAccuracy(rows: readonly Row[], threshold: number): number {
  const ok = rows.filter((r) => (r.top >= threshold) === (r.item.pages.length > 0)).length;
  return ok / rows.length;
}

const inChapter = GOLDEN.filter((g) => g.pages.length > 0);
const all = run(GOLDEN);
const rows = all.filter((r) => r.item.pages.length > 0);
const ooc = all.filter((r) => r.item.pages.length === 0);

// Probability that a random in-chapter question outscores a random
// out-of-chapter one (ROC AUC). Threshold-free measure of grounded separation.
function auc(): number {
  let wins = 0;
  for (const a of rows) for (const b of ooc) wins += a.top > b.top ? 1 : a.top === b.top ? 0.5 : 0;
  return wins / (rows.length * ooc.length);
}

const fmt = (n: number): string => n.toFixed(3);
const subset = (k: string): Row[] => (k === 'all' ? rows : rows.filter((r) => r.item.kind === k));

function printReport(): void {
  const table = [
    ['subset', 'n', 'recall@1', `recall@${RETRIEVAL.topK}`, 'MRR'],
    ...['all', 'direct', 'paraphrase', 'kid'].map((k) => {
      const r = subset(k);
      return [k, String(r.length), fmt(recallAt(r, 1)), fmt(recallAt(r, RETRIEVAL.topK)), fmt(mrr(r))];
    }),
  ];
  console.log(table.map((r) => r.join('\t')).join('\n'));
  const inS = rows.map((r) => r.top);
  const ooS = ooc.map((r) => r.top);
  console.log(
    `grounded accuracy @ ${groundednessThreshold('fallback')}: ${fmt(groundedAccuracy(all, groundednessThreshold('fallback')))} ` +
      `(always-grounded baseline ${fmt(rows.length / all.length)}); AUC ${fmt(auc())}\n` +
      `top score in-chapter ${fmt(Math.min(...inS))}..${fmt(Math.max(...inS))}, ` +
      `out-of-chapter ${fmt(Math.min(...ooS))}..${fmt(Math.max(...ooS))}`,
  );
  for (const r of rows.filter((x) => x.rank === null || x.rank > 1)) {
    console.log(`miss ${r.item.id} rank=${r.rank} top=${fmt(r.top)} "${r.item.question}"`);
  }
}

describe('retrieval eval (lexical fallback embedder)', () => {
  it('has a big enough golden set', () => {
    expect(GOLDEN.length).toBeGreaterThanOrEqual(100);
    expect(ooc.length).toBeGreaterThanOrEqual(16);
    expect(inChapter.length).toBe(rows.length);
  });

  it('prints the metrics table', () => {
    printReport();
  });

  // Floors sit a few points BELOW the measured lexical-fallback values
  // (recall@1 0.704, recall@5 0.981, MRR 0.816, paraphrase recall@5 0.971,
  // kid recall@5 1.000, grounded acc 0.871, AUC 0.755; four fixtures) so noise or a harmless tweak doesn't flap,
  // but a real regression in chunking / embedding / store fails the build.
  it('holds retrieval floors', () => {
    expect(recallAt(rows, 1)).toBeGreaterThanOrEqual(0.65);
    expect(recallAt(rows, RETRIEVAL.topK)).toBeGreaterThanOrEqual(0.94);
    expect(mrr(rows)).toBeGreaterThanOrEqual(0.77);
    expect(recallAt(subset('paraphrase'), RETRIEVAL.topK)).toBeGreaterThanOrEqual(0.92);
    expect(recallAt(subset('kid'), RETRIEVAL.topK)).toBeGreaterThanOrEqual(0.93);
  });

  // This eval runs the lexical fallback, so it checks the fallback threshold
  // (RETRIEVAL.lexicalGroundednessThreshold). It must never refuse a real
  // chapter question; off-topic ones are left to the tutor's grounding rule.
  // The neural 0.35 threshold must be validated with the neural model in a browser.
  it('holds the groundedness floors', () => {
    const t = groundednessThreshold('fallback');
    const keep = rows.filter((r) => r.top >= t).length / rows.length;
    expect(keep).toBe(1);
    expect(groundedAccuracy(all, t)).toBeGreaterThanOrEqual(0.85);
    expect(auc()).toBeGreaterThanOrEqual(0.70);
  });
});
