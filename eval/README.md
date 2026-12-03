# Curio evals
Two evals for the grounded-tutor pipeline, using two original fixture chapters
(`fixtures/`: "The Water Cycle", "Fractions", 6 pages each).
- **Retrieval eval** (`retrieval.test.ts`, runs in CI via `npm run eval` / `npm test`): real chunker,
  real `lexicalEmbed` fallback (the neural model can't run in node), real `VectorStore`. Measures
  recall@1, recall@5 (k = `RETRIEVAL.topK`), MRR, and grounded/not-grounded accuracy at
  `RETRIEVAL.groundednessThreshold`. Floors sit just below measured values, so regressions fail.
- **Faithfulness eval** (`faithfulness.ts`, opt-in, never in CI): retrieves top-k, asks Claude for a
  tutor answer with the real prompt builders, then a judge scores 0 / 0.5 / 1 ("every claim supported
  by the context"). Run: `ANTHROPIC_API_KEY=... npm run eval:faithfulness`
  (`EVAL_MODEL`, default `claude-haiku-5-5`; `EVAL_LIMIT`, default 20). Output: `eval/out/` (git-ignored).
## Adding golden pairs
Append a row `[kind, question, expectedPages]` to `golden-water.ts` or `golden-fractions.ts`
(`kind`: direct | paraphrase | kid). Out-of-chapter questions go in `golden-ooc.ts` with `[]` pages.
Then run `npm run eval`; if metrics moved, update the floors in `retrieval.test.ts` and this table.
## Baseline (lexical fallback, 59 in-chapter + 8 out-of-chapter)
recall@1 / recall@5 / MRR: all 0.678 / 0.983 / 0.802; direct 0.692 / 1.000 / 0.815;
paraphrase 0.600 / 0.950 / 0.754; kid 0.769 / 1.000 / 0.849.
Grounded accuracy at threshold 0.35: 0.493 (always answering "grounded" scores 0.881), AUC 0.797.
The 0.35 threshold is tuned for neural scores and is miscalibrated for the lexical scale
(in-chapter top scores 0.14-0.45, out-of-chapter 0.18-0.34). Faithfulness baseline: not yet run.
