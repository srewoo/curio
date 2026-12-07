import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, effectiveKidMode, type Settings } from '@/types/settings';
import { starsFor, type Rewards } from '@/lib/rewards/rewards';
import { useRewards } from './rewards';
import type { CounterName } from '@/lib/rewards/rewards';
import type { BadgeDef } from '@/lib/rewards/badges';
import { isMastered } from '@/lib/mastery/mastery';
import type { AssessmentAnswer, AssessmentQuestion, AssessmentResult, ChapterSummary, ChatTurn, Puzzle } from '@/types/session';
import { generateAssessment, DEFAULT_SPEC } from '@/lib/assessment/generate';
import { conceptResultsOf, gradeAssessment } from '@/lib/assessment/grade';
import type { ChapterProgress } from '@/types/progress';
import { getProgress, loadAllProgress, recordAttempt, topicLabel, clearAllProgress, renameProgress, deleteProgress, normalizeChapterKey } from '@/lib/progress/store';
import { findModel } from '@/config/providers';
import { PUZZLE, WEB_SEARCH } from '@/config/constants';
import { loadSettings, saveSettings as persistSettings, isProviderReady } from '@/lib/storage/settings-store';
import { setLlmMeter } from '@/lib/llm/client';
import { warmModelCache } from '@/lib/llm/models/cache';
import { useNavigation } from './navigation';
import { VectorStore } from '@/lib/index/vector-store';
import type { IngestProgress } from '@/lib/ingest/pipeline';
import type { ChapterSpan } from '@/lib/ingest/chapters';
import { generateSummary, reindex, retrieve } from '@/lib/rag/retriever';
import { pickEmbedder } from '@/lib/index/embedder-choice';
import { normalizeKey, type RestoredSession } from '@/lib/storage/session-store';
import { deleteGoal } from '@/lib/pacing/store';
import type { TeacherPack } from '@/lib/classroom/pack';
import { deleteFigures, loadFigures, saveFigures, type FigureMap } from '@/lib/figures/store';
import { produceAnswer } from '@/lib/chat/answer';
import { generatePuzzle } from '@/lib/puzzle/generate';
import { SessionBudget } from '@/lib/cost/budget';
import { useLearning } from './learning';
import { useIngest, type ChapterChoices, type ReadyChapter } from './ingest';
import type { CapturableTab } from '@/lib/ingest/web-capture';
import type { Concept, ConceptResult } from '@/types/mastery';
import type { TutorPromptOptions } from '@/lib/safety/system-prompt';
import type { Chunk } from '@/types/session';
import { checkTopic } from '@/lib/safety/topic-filter';
import { needsSecondPass, reviewDraft, REVIEW_UNAVAILABLE_REPLY } from '@/lib/safety/second-pass';
import { clearAllMastery, deleteMastery, renameMastery } from '@/lib/mastery/store';
import { saveLearnerNote } from '@/lib/profile/store';
import { clearAllBanks, deleteBank, saveGraded } from '@/lib/bank/store';
import type { BankSource } from '@/lib/bank/bank';
import { clearAllPaths, deletePath } from '@/lib/path/store';
import type { ChapterMastery } from '@/types/mastery';
import { generatePlacement, needsPlacement } from '@/lib/mastery/placement';
import { loadActiveSession, saveActiveSession, clearActiveSession, loadSessionByKey, deleteSessionByKey, renameSessionByKey } from '@/lib/storage/session-store';

export type Screen = 'loading' | 'onboarding' | 'upload' | 'ingesting' | 'chapters' | 'chat' | 'settings' | 'assessment' | 'results' | 'dashboard' | 'review' | 'study';

interface CurioContextValue {
  readonly screen: Screen;
  readonly settings: Settings;
  readonly ingestProgress: IngestProgress | null;
  readonly ingestNote: string | null;
  readonly summary: ChapterSummary | null;
  readonly history: readonly ChatTurn[];
  readonly turnsUntilPuzzle: number;
  readonly puzzle: Puzzle | null;
  readonly thinking: boolean;
  readonly banner: string | null;
  readonly canAssess: boolean;
  readonly assessmentQuestions: AssessmentQuestion[] | null;
  readonly assessmentResult: AssessmentResult | null;
  readonly assessmentBusy: boolean;
  readonly priorProgress: ChapterProgress | null;
  readonly recentProgress: ChapterProgress[];
  readonly chapterChoices: ChapterChoices | null;
  readonly selectChapterSpan: (span: ChapterSpan, whole?: boolean) => Promise<void>;
  readonly openBookChapters: (bookKey: string) => Promise<void>;
  readonly bookKey: string | undefined; // the open chapter's book, if any
  readonly capturableTab: CapturableTab | null;
  readonly startCapture: () => Promise<void>;
  readonly openSettings: () => void;
  readonly closeSettings: () => void;
  readonly saveSettings: (s: Settings) => Promise<void>;
  readonly refreshKey: () => Promise<void>;
  readonly startIngest: (files: File[]) => Promise<void>;
  readonly ask: (text: string) => Promise<void>;
  readonly dismissPuzzle: () => void;
  readonly notePuzzleResult: (correct: boolean) => void;
  readonly clearChapter: () => void;
  readonly startAssessment: () => Promise<void>;
  readonly submitAssessment: (answers: AssessmentAnswer[]) => Promise<void>;
  readonly backToChat: () => void;
  readonly goToDashboard: () => void;
  readonly backToLibrary: () => void;
  readonly clearProgress: () => Promise<void>;
  readonly loadChapterSession: (key: string) => Promise<void>;
  readonly renameChapter: (key: string, newTitle: string) => Promise<void>;
  readonly deleteChapter: (key: string) => Promise<void>;
  // Learning engine
  readonly concepts: readonly Concept[];
  readonly chapterKey: string | null; // mastery key of the open chapter
  readonly streamingText: string | null;
  readonly explainTarget: Concept | null;
  readonly startExplain: () => void;
  readonly cancelExplain: () => void;
  readonly reviewScope: string | null; // chapter key, or null = everything due
  readonly startReview: (scope: string | null) => void;
  readonly endReview: () => Promise<void>;
  readonly sourcesFor: (turn: ChatTurn, page: number) => Chunk[];
  readonly figureFor: (page: number) => string | undefined; // page picture (data URL)
  readonly assessmentKind: 'quiz' | 'placement';
  readonly canPlace: boolean; // new chapter: offer the opening placement check
  readonly startPlacement: () => Promise<void>;
  readonly learnerNote: string;
  readonly saveLearnerNote: (note: string) => Promise<void>;
  // Study tools (learning path, reader, question bank, sample-test practice)
  readonly mastery: ChapterMastery | null;
  readonly vectorStore: () => VectorStore | null;
  readonly openStudy: () => void;
  readonly startCustomQuiz: (questions: AssessmentQuestion[], source: BankSource, pack?: TeacherPack) => void;
  readonly quizPack: TeacherPack | null; // the teacher pack behind the current quiz, if any
  readonly recordConcepts: (results: readonly ConceptResult[]) => Promise<void>; // lesson / practice results → mastery
  readonly tutorOptions: () => TutorPromptOptions;
  readonly rewards: Rewards;
  readonly earnStars: (stars: number) => void;
  readonly countEvent: (counter: CounterName) => void;
  readonly justEarned: readonly BadgeDef[]; // badges to celebrate (toast)
  readonly dismissBadges: () => void;
  readonly kidMode: boolean;
  readonly memoryText: string; // cross-chapter journal the tutor is given ('' when off/empty)
  // Back / Home from any screen (src/state/navigation.ts)
  readonly canGoBack: boolean;
  readonly goBack: () => void;
  readonly goHome: () => void;
}

const CurioContext = createContext<CurioContextValue | null>(null);

let idCounter = 0;
const nextId = (): string => `t${++idCounter}`;

export function CurioProvider({ children }: { children: ReactNode }): JSX.Element {
  const [screen, setScreen] = useState<Screen>('loading');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [summary, setSummary] = useState<ChapterSummary | null>(null);
  const [history, setHistory] = useState<ChatTurn[]>([]);
  const [turnCount, setTurnCount] = useState(0);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [thinking, setThinking] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [assessmentQuestions, setAssessmentQuestions] = useState<AssessmentQuestion[] | null>(null);
  const [assessmentResult, setAssessmentResult] = useState<AssessmentResult | null>(null);
  const [assessmentBusy, setAssessmentBusy] = useState(false);
  const [priorProgress, setPriorProgress] = useState<ChapterProgress | null>(null);
  const [recentProgress, setRecentProgress] = useState<ChapterProgress[]>([]);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const [reviewScope, setReviewScope] = useState<string | null>(null);
  const [assessmentKind, setAssessmentKind] = useState<'quiz' | 'placement'>('quiz');
  const [figures, setFigures] = useState<FigureMap>(new Map());
  const [quizPack, setQuizPack] = useState<TeacherPack | null>(null);
  const { rewards, earnStars, countEvent, chapterMastered, justEarned, dismissBadges } = useRewards();
  const kidMode = effectiveKidMode(settings);
  // Colour theme → <html data-theme> (CSS in globals.css; absent = follow system).
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'light' || settings.theme === 'dark') root.dataset.theme = settings.theme;
    else delete root.dataset.theme;
  }, [settings.theme]);
  const learning = useLearning(settings);

  const storeRef = useRef<VectorStore | null>(null);
  const budgetRef = useRef<SessionBudget>(new SessionBudget());
  const prevScreenRef = useRef<Screen>('upload');
  const weakTopicsRef = useRef<string[]>([]); // topics to resurface this session
  const bookKeyRef = useRef<string | undefined>(undefined); // set when the chapter came from a saved book
  const quizSourceRef = useRef<BankSource>('quiz'); // where the current quiz's questions came from

  // A chapter is indexed (upload, picked book chapter, or web page): build the
  // summary, reload retention progress, persist, and open chat.
  const onChapterReady = useCallback(
    async ({ title, store, bookKey, figures: pictures }: ReadyChapter) => {
      storeRef.current = store;
      bookKeyRef.current = bookKey;
      const pics = pictures ?? new Map<number, string>();
      setFigures(pics);
      // A re-opened book chapter has no files at hand: keep pictures saved earlier.
      if (pictures) void saveFigures(normalizeKey(title), pictures);
      else void loadFigures(normalizeKey(title)).then(setFigures);
      const seed = await retrieve(store, title);
      const generatedSummary = await generateSummary(settings.provider, settings.textModel, title, seed.chunks);
      setSummary(generatedSummary);
      setHistory([]);
      setTurnCount(0);
      // Retention loop: reload prior progress for this chapter and seed the
      // session's weak-topic focus so puzzles/quiz revisit what was hard.
      const prior = await getProgress(title);
      setPriorProgress(prior);
      weakTopicsRef.current = prior ? [...prior.weakTopics] : [];
      void saveActiveSession(title, generatedSummary, [], 0, budgetRef.current.spentUsd, store, bookKey);
      void learning.openChapter(normalizeChapterKey(title), title, store.sample(12));
      setScreen('chat');
    },
    [settings.provider, settings.textModel, learning.openChapter],
  );

  // Every idea in the open chapter mastered → chapter badge + certificate.
  useEffect(() => {
    const m = learning.mastery;
    if (m && m.concepts.length > 0 && m.concepts.every((c) => isMastered(m.states[c.id]))) chapterMastered(m.key, m.title);
  }, [learning.mastery, chapterMastered]);

  const ingest = useIngest({ settings, goTo: setScreen, setBanner, onReady: onChapterReady });

  // Every model call is metered at the client funnel (src/lib/llm/client.ts).
  // Calls during an import aren't blocked mid-way (that would leave a half-read
  // chapter) but are still counted.
  const screenRef = useRef<Screen>(screen);
  screenRef.current = screen;
  useEffect(() => {
    setLlmMeter({
      blocked: () => budgetRef.current.state() === 'exceeded' && screenRef.current !== 'ingesting',
      record: (req, usage) => {
        const model = findModel(req.provider, req.model);
        if (model) budgetRef.current.add(usage, model);
        if (req.kind === 'webSearch') budgetRef.current.addUsd(WEB_SEARCH.feeEstimateUsd);
      },
    });
    return () => setLlmMeter(null);
  }, []);


  useEffect(() => {
    void (async () => {
      await warmModelCache(); // live model lists → prices + dropdowns before anything renders them
      const activeSettings = await loadSettings();
      setSettings(activeSettings);
      
      const ok = await isProviderReady(activeSettings);
      if (!ok) {
        setScreen('onboarding');
      } else {
        const restored = await loadActiveSession();
        if (restored) {
          await readyRestored(restored, activeSettings.language);
          void loadFigures(restored.key).then(setFigures);
          storeRef.current = restored.store;
          setSummary(restored.summary);
          setHistory(restored.history as ChatTurn[]);
          setTurnCount(restored.turnCount);
          budgetRef.current = new SessionBudget(activeSettings.sessionBudgetUsd, restored.spentUsd);
          bookKeyRef.current = restored.bookKey;
          void learning.openChapter(restored.key, restored.title);
          setScreen('chat');
        } else {
          setScreen('upload');
        }
      }
      setRecentProgress(await loadAllProgress());
    })();
  }, []);

  const refreshKey = useCallback(async () => {
    const fresh = await loadSettings();
    setSettings(fresh);
    setScreen((await isProviderReady(fresh)) ? 'upload' : 'onboarding');
  }, []);

  const saveSettings = useCallback(async (s: Settings) => {
    await persistSettings(s);
    setSettings(s);
    // Keep what was already spent: a new cap applies to this session's spend.
    budgetRef.current = new SessionBudget(s.sessionBudgetUsd, budgetRef.current.spentUsd);
    setScreen((await isProviderReady(s)) ? prevScreenRef.current : 'onboarding');
  }, []);

  const openSettings = useCallback(() => {
    setScreen((s) => {
      if (s !== 'settings' && s !== 'loading') prevScreenRef.current = s;
      return 'settings';
    });
  }, []);
  const closeSettings = useCallback(() => setScreen(prevScreenRef.current), []);

  const clearChapter = useCallback(() => {
    if (summary) void deleteFigures(normalizeKey(summary.title));
    setFigures(new Map());
    storeRef.current = null;
    setSummary(null);
    setHistory([]);
    setTurnCount(0);
    setPuzzle(null);
    setAssessmentQuestions(null);
    setAssessmentResult(null);
    setPriorProgress(null);
    ingest.resetIngest();
    bookKeyRef.current = undefined;
    weakTopicsRef.current = [];
    budgetRef.current = new SessionBudget(settings.sessionBudgetUsd);
    learning.closeChapter();
    void clearActiveSession();
    setScreen('upload');
  }, [settings.sessionBudgetUsd, learning.closeChapter, ingest.resetIngest, summary]);

  const addWeakTopic = (label: string): void => {
    const next = [label, ...weakTopicsRef.current.filter((t) => t !== label)].slice(0, 8);
    weakTopicsRef.current = next;
  };

  const notePuzzleResult = useCallback(
    (correct: boolean) => {
      if (!correct && puzzle && puzzle.kind !== 'fill-blank') addWeakTopic(topicLabel(puzzle.question));
      if (puzzle?.conceptId) void learning.record([{ conceptId: puzzle.conceptId, score: correct ? 1 : 0 }]);
      if (correct) earnStars(1);
    },
    [puzzle, learning.record, earnStars],
  );

  const startAssessment = useCallback(async () => {
    const store = storeRef.current;
    if (!store) return;
    setAssessmentKind('quiz');
    quizSourceRef.current = 'quiz';
    setQuizPack(null);
    setAssessmentQuestions(null);
    setAssessmentResult(null);
    setAssessmentBusy(true);
    setScreen('assessment');
    try {
      const chunks = store.sample(12);
      const focus = [...(learning.tutorOptions().struggling ?? []), ...weakTopicsRef.current];
      const qs = await generateAssessment(settings.provider, settings.textModel, settings.ageBand, chunks, DEFAULT_SPEC, focus, learning.concepts);
      setAssessmentQuestions(qs);
    } finally {
      setAssessmentBusy(false);
    }
  }, [settings.provider, settings.textModel, settings.ageBand, learning.concepts, learning.tutorOptions]);

  const submitAssessment = useCallback(
    async (answers: AssessmentAnswer[]) => {
      const store = storeRef.current;
      const qs = assessmentQuestions;
      if (!store || !qs) return;
      setAssessmentBusy(true);
      try {
        const chunks = store.sample(12);
        const result = await gradeAssessment(settings.provider, settings.textModel, qs, answers, chunks);
        setAssessmentResult(result);
        setScreen('results');
        // Placement seeds mastery only; it isn't a scored quiz attempt.
        if (assessmentKind === 'placement') {
          await learning.record(conceptResultsOf(result.items));
          return;
        }
        // Up to 5 stars for a quiz, by score.
        earnStars(starsFor(result.overallScore / 100, 5));
        if (result.overallScore >= 100) countEvent('perfectQuizzes');
        // Retention loop: fold missed questions into weak topics and persist the
        // attempt (score + topics only — no chapter content) for next time.
        for (const item of result.items) if (item.score < 0.5) addWeakTopic(topicLabel(item.question.question));
        const title = summary?.title ?? 'Your chapter';
        await recordAttempt(title, result.overallScore, weakTopicsRef.current, new Date().toISOString());
        await learning.record(conceptResultsOf(result.items));
        const key = learning.mastery?.key ?? normalizeChapterKey(title);
        await saveGraded(key, result.items, quizSourceRef.current);
        setRecentProgress(await loadAllProgress());
      } finally {
        setAssessmentBusy(false);
      }
    },
    [settings.provider, settings.textModel, assessmentQuestions, summary, learning.record, learning.mastery, assessmentKind, earnStars, countEvent],
  );

  const startPlacement = useCallback(async () => {
    const store = storeRef.current;
    if (!store || learning.concepts.length === 0) return;
    setAssessmentKind('placement');
    setQuizPack(null);
    setAssessmentQuestions(null);
    setAssessmentResult(null);
    setAssessmentBusy(true);
    setScreen('assessment');
    try {
      setAssessmentQuestions(
        await generatePlacement(settings.provider, settings.textModel, settings.ageBand, store.sample(12), learning.concepts),
      );
    } finally {
      setAssessmentBusy(false);
    }
  }, [settings.provider, settings.textModel, settings.ageBand, learning.concepts]);

  const backToChat = useCallback(() => setScreen('chat'), []);

  const maybePuzzle = useCallback(
    async (question: string) => {
      const store = storeRef.current;
      if (!store) return;
      const { chunks } = await retrieve(store, question);
      const p = await generatePuzzle(settings.provider, settings.textModel, settings.ageBand, chunks, weakTopicsRef.current, learning.concepts);
      if (p) setPuzzle(p);
    },
    [settings.provider, settings.textModel, settings.ageBand, learning.concepts],
  );

  // An "explain it back" reply: topic-filtered like chat, graded against the
  // chapter, and safety-reviewed for young children before it is shown.
  const answerExplanation = useCallback(
    async (store: VectorStore, text: string): Promise<ChatTurn> => {
      const topic = checkTopic(text, settings.language);
      if (!topic.allowed) {
        learning.cancelExplain();
        return { id: nextId(), role: 'tutor', text: topic.redirect!, groundedChunkIds: [] };
      }
      const turn = await learning.answerExplain(store, text);
      if (turn.explainScore !== undefined) earnStars(starsFor(turn.explainScore, 2));
      if ((turn.explainScore ?? 0) >= 1) countEvent('perfectExplains');
      if (needsSecondPass(settings.ageBand)) {
        const verdict = await reviewDraft(settings.provider, turn.text, settings.textModel);
        if (verdict === 'unsafe') return { ...turn, text: "Nice try! Let's look at that part of the chapter together." };
        if (verdict === 'unavailable') return { ...turn, text: REVIEW_UNAVAILABLE_REPLY };
      }
      return turn;
    },
    [learning.answerExplain, learning.cancelExplain, settings.ageBand, settings.provider, settings.textModel, settings.language, earnStars, countEvent],
  );

  const ask = useCallback(
    async (text: string) => {
      const store = storeRef.current;
      if (!store || thinking) return;
      if (budgetRef.current.state() === 'exceeded') {
        setBanner("We've reached this session's budget. Adjust it in Settings to keep going.");
        return;
      }
      const userTurn: ChatTurn = { id: nextId(), role: 'user', text, groundedChunkIds: [] };
      setHistory((h) => [...h, userTurn]);
      setThinking(true);
      setBanner(null);
      try {
        let tutorTurn: ChatTurn;
        if (learning.explainTarget) {
          tutorTurn = await answerExplanation(store, text);
        } else {
          const result = await produceAnswer(settings, store, [...history, userTurn], text, {
            tutor: { ...learning.tutorOptions(), kid: kidMode },
            onText: setStreamingText,
            chapterTitle: summary?.title,
            maxTokens: kidMode ? 500 : undefined,
          });
          if (result.kind === 'error') {
            setBanner(bannerFor(result.error.code));
            return;
          }
          tutorTurn = {
            id: nextId(),
            role: 'tutor',
            text: result.text,
            // Only a real chapter answer is grounded; refusals (not in chapter,
            // withheld by the safety review) cite nothing and can't be storyboarded.
            groundedChunkIds: result.kind === 'answer' ? result.retrieved.map((r) => r.chunk.id) : [],
            followUps: result.kind === 'answer' ? result.followUps.map((t) => ({ text: t })) : [],
            arithmeticFlag: result.kind === 'answer' ? result.arithmeticFlag : false,
            webSources: result.kind === 'web' ? result.sources : undefined,
            searchEntryHtml: result.kind === 'web' ? result.searchEntryHtml : undefined,
            hint: result.hint,
          };
        }
        const nextHistory = [...history, userTurn, tutorTurn];
        setHistory(nextHistory);
        setStreamingText(null);
        const nextCount = turnCount + 1;
        setTurnCount(nextCount);

        if (summary) {
          void saveActiveSession(summary.title, summary, nextHistory, nextCount, budgetRef.current.spentUsd, store, bookKeyRef.current);
        }

        if (nextCount % PUZZLE.everyNTurns === 0) await maybePuzzle(text);
      } finally {
        setStreamingText(null);
        setThinking(false);
      }
    },
    [settings, history, turnCount, thinking, maybePuzzle, summary, learning.explainTarget, learning.tutorOptions, answerExplanation, kidMode],
  );

  const startExplain = useCallback(() => {
    const turn = learning.startExplain();
    if (turn) setHistory((h) => [...h, turn]);
  }, [learning.startExplain]);

  const startReview = useCallback((scope: string | null) => {
    setReviewScope(scope);
    setScreen((s) => {
      if (s !== 'review') prevScreenRef.current = s;
      return 'review';
    });
  }, []);

  const endReview = useCallback(async () => {
    await learning.reload();
    setScreen(prevScreenRef.current === 'review' ? 'upload' : prevScreenRef.current);
  }, [learning.reload]);

  const sourcesFor = useCallback(
    (turn: ChatTurn, page: number): Chunk[] =>
      storeRef.current?.byIds(turn.groundedChunkIds).filter((c) => c.page === page) ?? [],
    [],
  );

  const figureFor = useCallback((page: number): string | undefined => figures.get(page), [figures]);

  const persistLearnerNote = useCallback(
    async (note: string) => {
      await saveLearnerNote(note);
      learning.setLearnerNote(note.trim());
    },
    [learning.setLearnerNote],
  );

  const dismissPuzzle = useCallback(() => setPuzzle(null), []);

  const goToDashboard = useCallback(() => setScreen('dashboard'), []);
  const backToLibrary = useCallback(() => setScreen('upload'), []);
  const clearProgress = useCallback(async () => {
    await clearAllProgress();
    await clearAllMastery();
    await clearAllBanks();
    await clearAllPaths(); // paths reference concept ids that were just wiped
    await learning.reload();
    setRecentProgress([]);
  }, [learning.reload]);

  const loadChapterSession = useCallback(async (chapterKey: string) => {
    const restored = await loadSessionByKey(chapterKey);
    if (restored) {
      await readyRestored(restored, settings.language);
      void loadFigures(restored.key).then(setFigures);
      storeRef.current = restored.store;
      setSummary(restored.summary);
      setHistory(restored.history as ChatTurn[]);
      setTurnCount(restored.turnCount);
      budgetRef.current = new SessionBudget(settings.sessionBudgetUsd, restored.spentUsd);
      bookKeyRef.current = restored.bookKey;
      void learning.openChapter(restored.key, restored.title, restored.store.sample(12));
      setScreen('chat');
    } else {
      setBanner('Could not load that chapter. Please try uploading it again.');
    }
  }, [settings.sessionBudgetUsd, settings.language, learning.openChapter]);

  const renameChapter = useCallback(async (chapterKey: string, newTitle: string) => {
    await renameSessionByKey(chapterKey, newTitle);
    await renameProgress(chapterKey, newTitle);
    await renameMastery(chapterKey, newTitle);
    setRecentProgress(await loadAllProgress());
    if (summary && normalizeChapterKey(summary.title) === chapterKey) {
      setSummary({
        ...summary,
        title: newTitle,
      });
    }
  }, [summary]);

  const deleteChapter = useCallback(async (chapterKey: string) => {
    await deleteSessionByKey(chapterKey);
    await deleteProgress(chapterKey);
    await deleteMastery(chapterKey);
    await deleteBank(chapterKey);
    await deletePath(chapterKey);
    await deleteFigures(chapterKey);
    await deleteGoal(chapterKey);
    setRecentProgress(await loadAllProgress());
    if (summary && normalizeChapterKey(summary.title) === chapterKey) {
      storeRef.current = null;
      setSummary(null);
      setHistory([]);
      setTurnCount(0);
      learning.closeChapter();
      setScreen('upload');
    }
  }, [summary, learning.closeChapter]);

  const vectorStore = useCallback(() => storeRef.current, []);
  const hasChapter = useCallback(() => storeRef.current !== null, []);
  // Leaving a flashcard review by Back/Home must refresh mastery like "Done" does.
  const onLeave = useCallback((from: Screen) => {
    if (from === 'review') void learning.reload();
  }, [learning.reload]);
  const nav = useNavigation(screen, setScreen, hasChapter, onLeave);
  const openStudy = useCallback(() => setScreen('study'), []);
  // A quiz from ready-made questions (question bank practice, a teacher's
  // worksheet, or sample-test practice) — graded and recorded like any quiz.
  const startCustomQuiz = useCallback((questions: AssessmentQuestion[], source: BankSource, pack?: TeacherPack) => {
    if (questions.length === 0) return;
    setQuizPack(pack ?? null);
    quizSourceRef.current = source;
    setAssessmentKind('quiz');
    setAssessmentResult(null);
    setAssessmentQuestions(questions);
    setScreen('assessment');
  }, []);

  const value = useMemo<CurioContextValue>(
    () => ({
      screen,
      settings,
      ingestProgress: ingest.progress,
      ingestNote: ingest.note,
      summary,
      history,
      turnsUntilPuzzle: PUZZLE.everyNTurns - (turnCount % PUZZLE.everyNTurns),
      puzzle,
      thinking,
      banner,
      canAssess: summary !== null,
      assessmentQuestions,
      assessmentResult,
      assessmentBusy,
      priorProgress,
      recentProgress,
      chapterChoices: ingest.choices,
      selectChapterSpan: ingest.selectChapterSpan,
      openBookChapters: ingest.openBookChapters,
      bookKey: bookKeyRef.current,
      capturableTab: ingest.capturable,
      startCapture: ingest.startCapture,
      openSettings,
      closeSettings,
      saveSettings,
      refreshKey,
      startIngest: ingest.startIngest,
      ask,
      dismissPuzzle,
      notePuzzleResult,
      clearChapter,
      startAssessment,
      submitAssessment,
      backToChat,
      goToDashboard,
      backToLibrary,
      clearProgress,
      loadChapterSession,
      renameChapter,
      deleteChapter,
      concepts: learning.concepts,
      chapterKey: learning.mastery?.key ?? null,
      streamingText,
      explainTarget: learning.explainTarget,
      startExplain,
      cancelExplain: learning.cancelExplain,
      reviewScope,
      startReview,
      endReview,
      sourcesFor,
      figureFor,
      learnerNote: learning.learnerNote,
      saveLearnerNote: persistLearnerNote,
      assessmentKind,
      canPlace: needsPlacement(learning.mastery),
      startPlacement,
      mastery: learning.mastery,
      vectorStore,
      openStudy,
      startCustomQuiz,
      quizPack,
      recordConcepts: learning.record,
      rewards,
      earnStars,
      countEvent,
      justEarned,
      dismissBadges,
      kidMode,
      tutorOptions: learning.tutorOptions,
      memoryText: learning.memoryText,
      canGoBack: nav.canGoBack,
      goBack: nav.goBack,
      goHome: nav.goHome,
    }),
    [quizPack, rewards, earnStars, countEvent, justEarned, dismissBadges, kidMode, learning.record, learning.tutorOptions, nav.canGoBack, nav.goBack, nav.goHome, learning.memoryText, vectorStore, openStudy, startCustomQuiz, assessmentKind, startPlacement, streamingText, learning.concepts, learning.mastery, learning.explainTarget, learning.cancelExplain, learning.learnerNote, startExplain, reviewScope, startReview, endReview, sourcesFor, figureFor, persistLearnerNote, ingest.progress, ingest.note, ingest.choices, ingest.capturable, ingest.selectChapterSpan, ingest.openBookChapters, ingest.startCapture, ingest.startIngest, screen, settings, summary, history, turnCount, puzzle, thinking, banner, assessmentQuestions, assessmentResult, assessmentBusy, priorProgress, recentProgress, openSettings, closeSettings, saveSettings, refreshKey, ask, dismissPuzzle, notePuzzleResult, clearChapter, startAssessment, submitAssessment, backToChat, goToDashboard, backToLibrary, clearProgress, loadChapterSession, renameChapter, deleteChapter],
  );

  return <CurioContext.Provider value={value}>{children}</CurioContext.Provider>;
}

export function useCurio(): CurioContextValue {
  const ctx = useContext(CurioContext);
  if (!ctx) throw new Error('useCurio must be used within CurioProvider');
  return ctx;
}

// Sessions saved before embedders were recorded: their vectors' space is
// unknown, so rebuild them in the space this chapter would get today.
async function readyRestored(restored: RestoredSession, language: string): Promise<void> {
  if (!restored.needsReindex) return;
  const sample = restored.store.sample(40).map((c) => c.text).join('\n');
  await reindex(restored.store, pickEmbedder(sample, language));
}

function bannerForCode(): Record<string, string> {
  return {
    invalid_key: 'Your API key looks invalid or expired. A grown-up can update it in Settings.',
    no_key: 'No API key set. Ask a grown-up to add one in Settings.',
    rate_limited: 'The tutor is resting for a moment (rate limit). Try again shortly.',
    server: 'The provider had a hiccup. Please try again.',
    network: "Couldn't reach the provider. Check your connection.",
    blocked: 'That response was blocked for safety. Try rephrasing.',
    budget: "We've reached this session's budget. A grown-up can raise it in Settings.",
    unknown: 'Something went wrong. Please try again.',
  };
}
function bannerFor(code: string): string {
  return bannerForCode()[code] ?? bannerForCode().unknown!;
}
