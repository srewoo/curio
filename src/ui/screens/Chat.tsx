import { useEffect, useRef, useState } from 'react';
import { useCurio } from '@/state/store';
import { effectiveTutorMode } from '@/types/settings';
import { Icon } from '@/ui/components/Icon';
import { ChatBubble, StreamingBubble } from '@/ui/components/ChatBubble';
import { useDictation } from '@/ui/hooks/useDictation';
import { PuzzleCard } from './Puzzle';
import { chatToMarkdown, downloadText, safeFileName } from '@/lib/export/markdown';
import { useStoryboard } from '@/ui/hooks/useStoryboard';
import { StoryPlayer } from '@/ui/components/StoryPlayer';
import { shouldWarnBeforeQuiz, unstudiedConcepts } from '@/lib/mastery/mastery';
import { MIN_TRIES_FOR_REVEAL, MIN_TRIES_WHEN_ASKED } from '@/lib/tutor/hint-gate';
import { StarsBadge } from '@/ui/components/StarsBadge';

const SHOW_ANSWER = 'Please show me the full worked answer now.';

// Chat tutor (mockup screen 3). Streams-in via the store; shows follow-ups and
// injects a puzzle every 5th turn. Learning actions: explain it back, cards.
export function Chat(): JSX.Element {
  const {
    summary, history, thinking, turnsUntilPuzzle, puzzle, ask, dismissPuzzle, notePuzzleResult, startAssessment,
    clearChapter, backToLibrary, settings, streamingText, concepts, chapterKey, explainTarget, startExplain,
    cancelExplain, startReview, sourcesFor, canPlace, startPlacement, bookKey, openBookChapters, ingestNote, openStudy,
    mastery, figureFor, kidMode,
  } = useCurio();
  // Turns already on screen when the chat opened are never auto-read.
  const seenAtOpen = useRef(new Set(history.map((t) => t.id)));
  const storyboard = useStoryboard();
  const [noteDismissed, setNoteDismissed] = useState(false);
  const [input, setInput] = useState('');
  const [placementDismissed, setPlacementDismissed] = useState(false);
  const [quizNudge, setQuizNudge] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const dictation = useDictation(settings.language, setInput);
  const hintMode = effectiveTutorMode(settings) === 'hints';
  const lastTurn = history[history.length - 1];
  const prevTurn = history[history.length - 2];
  // Only a grounded chapter answer to a real question can become a storyboard.
  // Open homework problem (hint-first): tries so far, and whether asking for
  // the answer would unlock it yet.
  const openProblem = hintMode && lastTurn?.role === 'tutor' && lastTurn.hint?.problemOpen ? lastTurn.hint : null;
  const canAskAnswer = !openProblem || openProblem.tries >= MIN_TRIES_WHEN_ASKED;
  const canStoryboard =
    lastTurn?.role === 'tutor' && prevTurn?.role === 'user' && lastTurn.groundedChunkIds.length > 0 && lastTurn.explainScore === undefined;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [history.length, thinking, puzzle, streamingText]);

  // Learn before testing: nudge (never block) when most ideas aren't learnt yet.
  function testMe(): void {
    if (shouldWarnBeforeQuiz(mastery)) return setQuizNudge(true);
    void startAssessment();
  }
  const unstudied = unstudiedConcepts(mastery).length;

  function submit(text: string): void {
    const trimmed = text.trim();
    if (!trimmed || thinking) return;
    setInput('');
    void ask(trimmed);
  }

  return (
    <div className="flex flex-col min-h-[340px]">
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <div className="w-7 h-7 rounded-lg bg-sage text-sage-ink flex items-center justify-center"><Icon name="book" /></div>
        <div className="text-[15px] font-medium tracking-tight">{summary?.title ?? 'Your chapter'}</div>
        <span className="ml-auto"><StarsBadge big={kidMode} /></span>
        <span className="text-[11px] text-ink-3 bg-paper-2 px-2.5 py-1 rounded-full border border-line whitespace-nowrap">
          {turnsUntilPuzzle} of 5 until next puzzle
        </span>
        <button className="curio-btn py-1.5 px-3 text-xs" onClick={backToLibrary} disabled={thinking} title="Go back to the library upload screen">
          <Icon name="home" size={13} /> Library
        </button>
        {bookKey && (
          <button className="curio-btn py-1.5 px-3 text-xs" onClick={() => void openBookChapters(bookKey)} disabled={thinking} title="Pick another chapter from this book">
            <Icon name="book" size={13} /> Chapters
          </button>
        )}
        {chapterKey && (
          <button className="curio-btn py-1.5 px-3 text-xs" onClick={openStudy} disabled={thinking} title="Your learning path, reading mode and question bank">
            <Icon name="book" size={13} /> Learn
          </button>
        )}
        {history.length > 0 && (
          <button
            className="curio-btn py-1.5 px-3 text-xs"
            onClick={() => downloadText(safeFileName(summary?.title ?? 'curio', 'md'), chatToMarkdown(summary?.title ?? 'Study session', history, new Date()))}
            title="Save this conversation as a Markdown file"
          >
            <Icon name="file" size={13} /> Export
          </button>
        )}
        {chapterKey && concepts.length > 0 && (
          <button className="curio-btn py-1.5 px-3 text-xs" onClick={() => startReview(chapterKey)} disabled={thinking} title="Practise this chapter's flashcards">
            <Icon name="cards" size={13} /> Cards
          </button>
        )}
        <button className="curio-btn py-1.5 px-3 text-xs" onClick={testMe} disabled={thinking} title="Take an end-of-chapter quiz">
          <Icon name="bulb" size={13} /> Test me
        </button>
        <button
          className="curio-btn py-1.5 px-3 text-xs border border-red-line text-red-ink hover:bg-red-tint hover:border-red-ink"
          onClick={clearChapter}
          disabled={thinking}
          title="Discard this chapter and delete session data"
        >
          <Icon name="trash" size={13} /> Discard
        </button>
      </div>

      {ingestNote && !noteDismissed && (
        <div className="mb-3 rounded-lg bg-amber-tint text-amber-ink text-xs px-3 py-2 flex items-start gap-2" role="status">
          <span className="flex-1">{ingestNote}</span>
          <button className="underline" onClick={() => setNoteDismissed(true)}>OK</button>
        </div>
      )}

      {quizNudge && (
        <div className="curio-card p-4 mb-3 flex items-center gap-3 bg-amber-tint border-amber-ink/30" role="status">
          <div className="flex-1">
            <div className="text-sm font-medium">You haven't learnt {unstudied} of {concepts.length} ideas yet</div>
            <div className="text-xs text-ink-2 mt-0.5">The quiz covers the whole chapter. Learning first usually goes better.</div>
          </div>
          <button className="curio-btn" onClick={() => { setQuizNudge(false); void startAssessment(); }}>Quiz anyway</button>
          <button className="curio-btn curio-btn-primary" onClick={() => { setQuizNudge(false); openStudy(); }}>Learn first</button>
        </div>
      )}

      {canPlace && !placementDismissed && (
        <div className="curio-card p-4 mb-3 flex items-center gap-3 bg-sage-tint border-sage-line">
          <div className="flex-1">
            <div className="text-sm font-medium">New chapter! Ready to learn it?</div>
            <div className="text-xs text-ink-2 mt-0.5">
              Curio will teach the key ideas one at a time. Already know some? A 1-minute check (no score) skips those.
            </div>
          </div>
          <button className="curio-btn" onClick={() => setPlacementDismissed(true)}>Not now</button>
          <button className="curio-btn" onClick={() => void startPlacement()}>Start check</button>
          <button className="curio-btn curio-btn-primary" onClick={() => { setPlacementDismissed(true); openStudy(); }}>Start learning</button>
        </div>
      )}

      {kidMode && chapterKey && concepts.length > 0 && !explainTarget && (
        <button className="curio-card p-4 mb-3 bg-sage-tint border-sage-line text-left flex items-center gap-3 w-full hover:border-sage" onClick={openStudy}>
          <span className="text-2xl" aria-hidden>📖</span>
          <span className="flex-1">
            <span className="block text-base font-medium">Start today's lesson</span>
            <span className="block text-sm text-ink-2">Curio teaches you, then asks a question. Earn stars!</span>
          </span>
        </button>
      )}

      {history.length === 0 && summary && (
        <div className="curio-card p-4 mb-3">
          <p className="text-sm text-ink-2 leading-relaxed mb-3">{summary.overview}</p>
          <div className="text-[11px] text-ink-3 mb-1.5">Try one of these to start</div>
          <div className="flex flex-col gap-1.5">
            {summary.starters.map((s, i) => (
              <button key={i} className="text-left px-3 py-2 bg-card border border-line rounded-lg text-sm hover:bg-paper-2" onClick={() => submit(s)}>{s}</button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3.5 flex-1">
        {history.map((turn) => (
          <ChatBubble
            key={turn.id}
            turn={turn}
            onFollowUp={submit}
            sourcesFor={sourcesFor}
            figureFor={figureFor}
            language={settings.language}
            age={settings.ageBand}
            large={kidMode}
            autoSpeak={kidMode && !seenAtOpen.current.has(turn.id)}
          />
        ))}
        {streamingText && <StreamingBubble text={streamingText} />}
        {thinking && !streamingText && <div className="self-start text-sm text-ink-3 italic">Curio is thinking…</div>}
        {storyboard.story && storyboard.forTurn === lastTurn?.id && <StoryPlayer story={storyboard.story} onClose={storyboard.close} />}
        {storyboard.error && <p className="self-start text-xs text-amber-ink">{storyboard.error}</p>}
        {puzzle && <PuzzleCard puzzle={puzzle} onDone={dismissPuzzle} onAnswered={notePuzzleResult} />}
        <div ref={endRef} />
      </div>

      <div className="flex flex-wrap gap-1.5 mt-3">
        {openProblem && !thinking && !explainTarget && (
          <span className="text-[12px] text-ink-2 bg-paper-2 border border-line rounded-full px-3 py-1.5" role="status">
            Your tries: {Math.min(openProblem.tries, MIN_TRIES_FOR_REVEAL)} of {MIN_TRIES_FOR_REVEAL}
          </span>
        )}
        {hintMode && !thinking && !explainTarget && lastTurn?.role === 'tutor' && lastTurn.explainScore === undefined && (
          <button
            className="curio-pill"
            disabled={!canAskAnswer}
            title={canAskAnswer ? undefined : 'Have one go first — then you can see the full answer.'}
            onClick={() => submit(SHOW_ANSWER)}
          >
            {canAskAnswer ? 'Show me the full answer' : 'Full answer unlocks after one try'}
          </button>
        )}
        {canStoryboard && !thinking && !explainTarget && storyboard.forTurn !== lastTurn.id && (
          <button className="curio-pill" disabled={storyboard.busy} onClick={() => void storyboard.make(prevTurn!, lastTurn!)}>
            Show it step by step
          </button>
        )}
        {storyboard.busy && storyboard.forTurn === lastTurn?.id && <span className="text-xs text-ink-3 italic self-center">Drawing it step by step…</span>}
        {concepts.length > 0 && !thinking && !explainTarget && (
          <button className="curio-pill" onClick={startExplain} title="Explain an idea in your own words">Explain it back</button>
        )}
        {explainTarget && (
          <span className="text-[12px] text-sage-deep bg-sage-tint rounded-full px-3 py-1.5 flex items-center gap-2">
            Explaining: <b>{explainTarget.name}</b>
            <button className="text-ink-3 hover:text-ink underline" onClick={cancelExplain}>skip</button>
          </span>
        )}
      </div>

      {dictation.error && <p className="text-xs text-amber-ink mt-2">{dictation.error}</p>}
      <div className="flex gap-2 items-center pt-4 mt-3 -mx-8 px-3 pb-1 border-t border-line bg-paper-2">
        <input
          className={`curio-input flex-1 ${kidMode ? 'text-base py-3' : ''}`}
          placeholder={explainTarget ? 'Explain it in your own words…' : 'Ask about the chapter…'}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') submit(input); }}
        />
        {settings.voiceInput && dictation.supported && (
          <button
            className={`w-9 h-9 rounded-lg flex items-center justify-center border ${dictation.listening ? 'bg-amber-tint text-amber-ink border-amber-ink/30' : 'border-line-2 text-ink-2'}`}
            aria-label={dictation.listening ? 'Stop listening' : 'Speak your question'}
            aria-pressed={dictation.listening}
            onClick={dictation.toggle}
          >
            <Icon name="mic" size={16} />
          </button>
        )}
        <button className="bg-sage text-sage-ink w-9 h-9 rounded-lg flex items-center justify-center disabled:opacity-50" aria-label="Send" disabled={thinking} onClick={() => submit(input)}>
          <Icon name="arrow-up" />
        </button>
      </div>
    </div>
  );
}
