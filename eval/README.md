# Curio evals
Two evals for the grounded-tutor pipeline, using four original fixture chapters
(`fixtures/`: "The Water Cycle", "Fractions", "Early River Valley Civilisations", "Photosynthesis and
Plant Nutrition", 6 pages each).
- **Retrieval eval** (`retrieval.test.ts`, runs in CI via `npm run eval` / `npm test`): real chunker,
  real `lexicalEmbed` fallback (the neural model can't run in node), real `VectorStore`. Measures
  recall@1, recall@5 (k = `RETRIEVAL.topK`), MRR, and grounded/not-grounded accuracy at
  `RETRIEVAL.groundednessThreshold`. Floors sit just below measured values, so regressions fail.
- **Faithfulness eval** (`faithfulness.ts`, opt-in, never in CI): retrieves top-k, asks Claude for a
  tutor answer with the real prompt builders, then a judge scores 0 / 0.5 / 1 ("every claim supported
  by the context"). Run: `ANTHROPIC_API_KEY=... npm run eval:faithfulness`
  (`EVAL_MODEL`, default `claude-haiku-5-5`; `EVAL_LIMIT`, default 20). Output: `eval/out/` (git-ignored).
## Adding golden pairs
Append a row `[kind, question, expectedPages]` to `golden-water.ts`, `golden-fractions.ts`, `golden-history.ts` or `golden-biology.ts`
(`kind`: direct | paraphrase | kid). Out-of-chapter questions go in `golden-ooc.ts` with `[]` pages.
Then run `npm run eval`; if metrics moved, update the floors in `retrieval.test.ts` and this table.
## Baseline (lexical fallback, 4 fixtures, 108 in-chapter + 16 out-of-chapter)
recall@1 / recall@5 / MRR: all 0.704 / 0.981 / 0.816; direct 0.755 / 0.980 / 0.848;
paraphrase 0.647 / 0.971 / 0.777; kid 0.680 / 1.000 / 0.808.
Per chapter (recall@1 / recall@5 / MRR): water 0.733 / 1.000 / 0.847; fractions 0.621 / 0.966 / 0.755;
history 0.640 / 0.960 / 0.773; biology 0.833 / 1.000 / 0.896.
Grounded accuracy at the lexical threshold 0.12: 0.871 (always answering "grounded" scores 0.871), AUC 0.755.
Lexical scores don't separate off-topic questions (in-chapter top scores 0.14-0.45, out-of-chapter
0.18-0.34); the neural 0.35 threshold must be validated in a browser. Faithfulness baseline: not yet run.
