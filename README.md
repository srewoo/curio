# Curio — AI Chapter Tutor (Chrome Extension)

A private, grounded, age-appropriate AI tutor for a single chapter. Client-only MV3 extension. See [`prd.md`](./prd.md) (v0.2) and [`trd.md`](./trd.md) for intent and design; UI is derived from [`design/mockups.html`](./design/mockups.html).

## Quick start

```bash
npm install
npm run build        # tsc + vite build + fix reserved filenames + zip  →  dist/ and release/curio-<version>.zip
npm test             # vitest (pure-logic unit tests)
npm run dev          # vite dev server / HMR
```

`npm run build` produces two things: `dist/` (load unpacked for local testing) and `release/curio-<version>.zip` (ready to upload to the Chrome Web Store). Store listing assets (screenshots, promo tiles, suggested copy) live in [`webstore/`](./webstore/README.md).

### Load the built extension in Chrome

1. `npm run build`
2. Open `chrome://extensions`, enable **Developer mode**.
3. **Load unpacked** → select the `dist/` folder.
4. Click the Curio toolbar icon → a maximized window opens (PRD §6.1).
5. First run: a grown-up pastes a provider API key (Anthropic / OpenAI / Gemini / OpenRouter) — it is validated, then stored locally only.

## Architecture (TRD §3)

- **Popup page** (React + TS + Tailwind) owns **all** session state — chapter extracts, embeddings, vector store, chat.
- **Local storage, scrambled at rest**: Session data is serialized, encrypted with browser-native `AES-GCM-256`, and saved in `chrome.storage.local` to survive popup closures. The key is stored in the same profile (`curio.sessionCryptoKey`), so this guards against casual viewing only — not against anyone with access to the Chrome profile.
- **Service worker** is a **stateless broker**: attaches the API key (read from `chrome.storage.local`), applies retry/backoff, and returns results. Holds no chapter state (MV3 workers are evicted when idle).
- **Only egress:** the selected provider's HTTPS API + a one-time embedding-model weights fetch (cached in the browser, not bundled).

### Source map

| Area | Path |
|------|------|
| Types / config | `src/types`, `src/config` |
| Settings + key storage | `src/lib/storage` |
| Provider adapters (D7) | `src/lib/llm` |
| Ingestion (readers, vision, moderation, pipeline) | `src/lib/ingest` |
| Indexing (chunk, embeddings, vector store) | `src/lib/index` |
| RAG (prompt, sanitize/D8, retriever) | `src/lib/rag` |
| Safety (system prompt, topic filter, 2nd-pass) | `src/lib/safety` |
| Cost / budget | `src/lib/cost` |
| UI screens | `src/ui/screens`, `src/state/store.tsx` |
| Service worker | `src/background/service-worker.ts` |

## Status — what's real vs. follow-up

**Implemented & buildable:**
* **MV3 Scaffold**: Client-side extension skeleton designed for child-safe education.
* **Provider Adapters**: OpenAI, Anthropic, Gemini, and **OpenRouter** API key integrations with full text + vision capabilities.
* **Local In-Browser RAG**: Cosine vector store, chunking, and local vector embeddings using transformers.js **with automatic lexical fallback** if SIMD/WASM is disabled under Chrome CSP.
* **Session Resiliency & Chapter Library**: Stored locally, scrambled with AES-GCM-256 (casual-viewing protection; see Architecture). Saves up to 5 concurrent chapter summaries, vector chunks, chat histories, and budgets. Click any card in the library list to restore its state instantly, or use inline controls to rename or delete chapters from local storage.
* **Performance Dashboard**: Visualizes assessment attempt histories over time using custom lightweight SVG progression sparklines, tracking score gains and weak-to-strong subject review lists.
* **Interactive SVG & Mermaid Diagrams**: Lazily parses Mermaid flowchart markdown blocks and compiles custom responsive SVGs dynamically inside user chats to plot water cycles, geometry, coordinate planes, and math concepts.
* **Math & LaTeX Integrity**: KaTeX MathML native rendering (saving bundle space) backed by a local `mathjs` **arithmetic verifier** that flags tutor math slips and limits assessment credit for invalid student calculations.
* **Child Safety Measures**: Pre-filter RegExp blockages, dynamic age-based system prompting (under 9, 10-13, 14+), parental minors-consent screens, prompt-injection sanitization, and secondary LLM safety checks.
* **Multi-chapter split detection** and ingest progress meters.
* **Learning engine** (`src/lib/mastery`): 4–8 key concepts extracted per chapter (fact / idea / skill) with flashcards; quiz questions and puzzles tagged by concept; a mastery score weighted toward recent answers that needs 3+ correct answers before "mastered"; spaced review on a fixed ladder per concept type; a toolbar badge for due reviews (`chrome.alarms`, built from due dates only, no chapter content).
* **Hint-first tutoring** (default for under-13s): guides homework with hints; shows the full worked solution after two tries or when asked. **Explain it back**: the child explains a concept in their own words and gets graded feedback. Missed quiz answers are labelled with why (forgot / mixed up / used it wrong / small slip).
* **Page citations** `[p. N]`: citations to pages that weren't retrieved are removed; clicking a chip opens the source passage.
* **Native token streaming** for all four providers (SSE). Ages at or below the second-pass safety gate still get the full answer only after review.
* **Read aloud** (`speechSynthesis`) and opt-in **voice input** (disclosed: Chrome sends audio to Google).
* **More inputs**: EPUB (TOC → chapters), PDFs read from their text layer (vision only for scanned pages, rendered lazily) with bookmarks → chapters, video/audio transcribed **on-device** with Whisper (transformers.js), and **"Learn from the page you were reading"** via `activeTab` + `scripting` (no host permissions).
* **Multi-chapter books**: pick a chapter before anything is read; the book is saved (encrypted) so any other chapter opens later without re-uploading. Library now lists every saved chapter (up to 20) plus books, with `unlimitedStorage`.
* **Export & report**: chat → Markdown study sheet; Dashboard → printable/PDF progress report.
* **Placement check**: on a new chapter, an optional one-question-per-concept check (with an honest "not sure" option) seeds mastery and the review schedule, so known material becomes review instead of teaching.
* **Optional web search** (Settings, off by default, PIN-protected): questions the chapter doesn't cover can be answered via the provider's built-in search tool — Anthropic `web_search_20250305`, OpenAI Responses `web_search`, Gemini `google_search`, OpenRouter `web` plugin. Labelled "From the web", sources shown (https only), same topic filter + second-pass safety, and a per-search fee estimate counted in the session budget.
* **Parent tools**: weekly summary + per-concept mastery bars on the Dashboard, an optional encrypted learner note, and the **Settings PIN lock** (forgot-PIN reset also clears the API key).
* **Tests**: 468 unit tests (`npm test`) and 29 end-to-end tests (`npm run test:e2e`) that drive the built extension in Chromium with the AI provider mocked (`e2e/mock-provider.ts`) — covering upload → streamed cited answer, placement, library, EPUB/PDF books, web search on/off, PIN lock, export, and page capture.

**Also new:**
* **Chrome's built-in AI** (`src/lib/llm/chrome-ai.ts`): pick "Chrome's built-in AI (Gemini Nano)" — no API key, free, on-device. Runs in the Curio window via the Prompt API (Chrome 138+; needs ~22 GB free disk and a >4 GB GPU or 16 GB RAM), bypassing the key-holding service worker. English only, small context window (the chapter excerpt is trimmed to fit, keeping the question), no web search.
* **Every model call is metered** at the client funnel (`src/lib/llm/client.ts`) against the session budget; once it's used up, calls are refused (except mid-import and key checks).
* **Settings PIN**: PBKDF2-SHA256 (600k iterations), legacy hashes upgraded on unlock, lockout after 5 wrong tries (1 → 60 min).
* **Safety filter**: context-aware (biology terms like "sex cells" allowed) and covers Hindi, Bengali, Telugu, Marathi, Tamil and romanized Hindi — non-English lists need native-speaker review.

**New in 1.3 (ideas adapted from DeepTutor):**
* **Adaptive review schedule** (`src/lib/mastery/scheduler.ts`): FSRS-4.5 stability/difficulty model with per-concept-kind starting stability; ratings capped at "Good" so a lucky multiple-choice answer can't push a review out by months. Existing progress migrates.
* **Learning path** (Learn → My path): concepts in teaching order with "I can…" goals and prerequisites; the next step is re-planned locally from mastery (shore up a struggling concept's foundation first).
* **Question bank** (Learn → Questions): every quiz question kept with its score history; "keeps going wrong" list, miss-type breakdown, and a practice quiz from missed questions with no AI call.
* **Worksheet import & sample-test practice**: photo/PDF/Word/text or pasted questions → moderated → either the teacher's own questions (kept only if the chapter answers them) or 5 new questions in the past test's style.
* **Meaning-based grading**: short answers graded per rubric key point (shown as got / missing); fill-in-the-blank puzzles now actually check the answer (local match for case, typos, plurals and number forms, then a meaning check).
* **Reading mode** (Learn → Read): the chapter's pages rebuilt locally, side-by-side translation, tap-a-word meanings, sentence-highlighted read-aloud.
* **Cross-chapter memory**: a deterministic note of what was hard or mastered in other chapters, given to the tutor; parents see the exact text and can turn it off.
* **"Show it step by step"**: a tutor answer becomes a 2–6 frame storyboard; each frame's Mermaid diagram must parse and its arithmetic must check, with one automatic redraft, before it's shown.
* **Anki & calendar export** (Dashboard): flashcards as an Anki import file, upcoming review days as an `.ics` calendar.
* **Retrieval eval** (`eval/`, `npm run eval`): 59 golden questions + 8 off-chapter ones measuring recall@k, MRR and groundedness accuracy; opt-in faithfulness judge (`npm run eval:faithfulness`, needs `ANTHROPIC_API_KEY`).
* Under-11s: every generated translation, word meaning and storyboard passes the second-pass safety review (fails closed).

**New in 1.5:**
* **Guided lesson** (Learn → Lesson, now the first tab): Curio leads — the next few ideas on the path, each as a short grounded mini-lesson → one check question → feedback; a miss is re-taught once a different way. Results feed mastery and spaced review (`src/lib/lesson`).
* **Hint-first enforced in code** (`src/lib/tutor/hint-gate.ts`): tries are tracked per problem on each tutor turn; the full solution unlocks after 2 tries, or 1 try plus asking. A draft that gives the answer away is caught before display (locked problems aren't streamed), redrafted once, then cut back to a hint.
* **Pictures from the chapter** (`src/lib/figures`): photo/scanned pages with figures and text-PDF pages that draw images or diagrams are kept as small encrypted JPEGs (≤30 per chapter) and shown beside answers and lessons that cite them. Needs the original files, so chapters reopened from a saved book show only pictures saved at upload.
* **Multilingual retrieval**: chapters in another script, or a non-English reply language, are indexed with multilingual MiniLM (~118 MB one-time download); each index records its embedder and queries always use the same one. Lexical fallback now tokenizes any script. Chapter keys keep non-Latin letters (before, every Hindi/Tamil title collided on `chapter`). The multilingual groundedness threshold (0.35) comes from a small live measurement (see `constants.ts`); questions whose content words appear verbatim in the chapter are grounded lexically (hybrid, `src/lib/rag/hybrid.ts`). A proper Indic golden set is still to do.
* **Young-child mode** (Settings; default on at 8 and under): answers read aloud, under ~80 words, bigger text, lesson-first. **Stars and a daily streak** for correct work only (`src/lib/rewards`).
* **Easier setup**: a free on-device option is offered first when the computer can run it; a pasted key switches to its provider; a 3-step key guide per provider.
* **Whole-book learning** for bookmarked PDFs/EPUBs and saved books (≤400 pages).
* **Teacher packs** (Learn → Questions): export the chapter's questions (and an optional note) as a `.curio-pack.json`; students open it and practise against their own copy of the chapter. Questions only, strict schema, moderated on import (`src/lib/classroom`).
* **Test-date pacing** (Learn → Lesson): set a test date; Curio compares ideas learnt with a steady pace (on track / a little behind / behind), sizes each lesson to finish the day before, and switches lessons to revising the weakest ideas in the last 2 days (`src/lib/pacing`).
* **Badges and certificates**: 13 data-defined badges for real milestones (lessons, perfect quizzes and explain-backs, chapters mastered, streaks, stars) with a toast when earned; a printable "Chapter mastered" certificate per mastered chapter (Dashboard → Achievements). The name is typed at print time and never saved.
* **Class results without a server**: after a teacher pack, the student saves a results file (nickname, a score and miss reason per question — never their answers; nicknames reject digits and `@`). The teacher opens everyone's files for a class summary — students needing help first, hardest questions first, who missed each — and can print it (`src/lib/classroom/results.ts`).
* **Teacher helper**: drafts grounded questions with rubrics, the usual wrong idea, and distractors built from it; the teacher keeps the good ones for the next pack.
* **Dark mode** (Settings → Appearance; automatic by default): the palette is CSS variables, every text pair meets WCAG AA in both themes, diagrams follow the theme. Also fixes the `red-*` colours, which were never defined.
* **Eval**: 4 fixture chapters (water cycle, fractions, history, biology), 108 in-chapter + 16 off-chapter questions.

**Known follow-ups (tracked in TRD §16/§17):**
- **Non-English safety content** still needs native-speaker review: the Indic topic-filter lists, and translated crisis replies (deliberately not machine-translated; see `topic-filter.ts`).
- **Faithfulness eval** has still never been run (needs `ANTHROPIC_API_KEY`).
- **Lexical fallback can't detect off-topic questions** (eval: score ranges overlap), so in that mode the gate only rejects near-zero overlap and the tutor's grounding rule declines the rest; web-search fallback rarely triggers in that mode.
- **Network-loss resumability** during ingest (PRD §6.9): per-page failures are handled; whole-ingest resume is not.

## Privacy

Chapter content and history live in local storage, scrambled with AES-GCM (the key is in the same profile, so this stops casual viewing, not someone with access to the Chrome profile), and can be manually cleared at any time via the "Discard" header button or the "Clear Assessment History" dashboard button. The API key is stored in `chrome.storage.local`, never synced, never placed in page state. Your chosen LLM provider sees the chapter content and questions (disclosed at setup).
