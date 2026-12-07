import { useCallback, useEffect, useState } from 'react';
import { useCurio } from '@/state/store';
import { useLearningPath } from '@/ui/hooks/useLearningPath';
import { Rendered } from '@/ui/components/Rendered';
import { StarsBadge } from '@/ui/components/StarsBadge';
import { retrieve } from '@/lib/rag/retriever';
import { teachConcept, type LessonContent } from '@/lib/lesson/generate';
import { advance, answer, currentConcept, lessonQueue, LESSON_SIZE, newResult, startLesson, toCheck, type LessonState } from '@/lib/lesson/lesson';
import { isExamSoon, lessonSizeFor } from '@/lib/pacing/pacing';
import { useStudyGoal } from '@/ui/hooks/useStudyGoal';
import { PaceCard } from '@/ui/components/PaceCard';
import { citedPages } from '@/lib/figures/select';
import { canSpeak, speak, stopSpeaking } from '@/lib/speech/speak';

// Guided lesson: Curio teaches the next few ideas on the path, one at a time —
// mini-lesson → check question → feedback (re-taught once a different way after
// a miss). Results feed mastery and spaced review like any other practice.
export function LessonTab(): JSX.Element {
  const { settings, concepts, mastery, vectorStore, recordConcepts, tutorOptions, figureFor, earnStars, countEvent, kidMode, backToChat } = useCurio();
  const { path, busy } = useLearningPath();
  const study = useStudyGoal();
  const [lesson, setLesson] = useState<LessonState | null>(null);
  const [content, setContent] = useState<LessonContent | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);

  const conceptId = lesson ? currentConcept(lesson) : null;
  const concept = concepts.find((c) => c.id === conceptId) ?? null;
  const phase = lesson?.phase;
  const attempt = lesson?.attempt ?? 1;

  const load = useCallback(async () => {
    const store = vectorStore();
    if (!concept || !store) return;
    setLoading(true);
    setFailed(false);
    setContent(null);
    setPicked(null);
    try {
      const { chunks } = await retrieve(store, `${concept.name}. ${concept.front}`);
      const c = await teachConcept(settings, concept, chunks, attempt, tutorOptions());
      if (!c) setFailed(true);
      setContent(c);
    } finally {
      setLoading(false);
    }
  }, [concept, attempt, settings, tutorOptions, vectorStore]);

  // Fetch a mini-lesson whenever a teach step starts (new idea or re-teach).
  // Keyed on the step only: `load` also changes with settings, which must not
  // refetch (and re-bill) a lesson already on screen.
  const stepKey = phase === 'teach' && concept ? `${lesson?.index}:${concept.id}:${attempt}` : null;
  useEffect(() => {
    if (stepKey) void load();
  }, [stepKey]);

  // Young-child mode: read each mini-lesson aloud as it appears.
  useEffect(() => {
    if (kidMode && content && phase === 'teach' && canSpeak()) speak(content.lesson, settings.language, settings.ageBand);
    return () => stopSpeaking();
  }, [content, kidMode, phase, settings.language, settings.ageBand]);

  if (concepts.length === 0) return <p className="text-sm text-ink-2">Curio is still finding the key ideas in this chapter. Check back in a moment.</p>;
  if (busy || !path) return <p className="text-sm text-ink-3">Planning your lesson…</p>;

  const big = kidMode ? 'text-base' : 'text-sm';

  if (!lesson) {
    // A test date sizes today's lesson; right before it, lessons revise.
    const queue = lessonQueue(path, mastery, new Date(), lessonSizeFor(study.pace, LESSON_SIZE), isExamSoon(study.pace));
    const names = queue.map((id) => concepts.find((c) => c.id === id)?.name ?? id);
    return (
      <>
      <PaceCard goal={study.goal} pace={study.pace} onSet={study.setExamDate} onClear={study.clear} />
      <div className="curio-card p-5 bg-sage-tint border-sage-line">
        <div className="flex items-center mb-2">
          <div className="text-[11px] text-ink-3 uppercase tracking-wide">Today's lesson</div>
          <span className="ml-auto"><StarsBadge big={kidMode} /></span>
        </div>
        {queue.length === 0 ? (
          <p className={big}>You've learnt every idea in this chapter! Try the flashcards or a quiz to keep it fresh.</p>
        ) : (
          <>
            <p className={`${big} mb-2`}>Curio will teach you {queue.length === 1 ? 'one idea' : `${queue.length} ideas`}, one at a time, and check each with a question:</p>
            <ol className={`list-decimal pl-5 mb-4 ${big}`}>{names.map((n) => <li key={n}>{n}</li>)}</ol>
            <button className="curio-btn curio-btn-primary" onClick={() => setLesson(startLesson(queue))}>Start the lesson</button>
          </>
        )}
      </div>
      </>
    );
  }

  if (lesson.phase === 'done') {
    const right = lesson.results.filter((r) => r.score > 0).length;
    return (
      <div className="curio-card p-5 text-center">
        <div className="text-3xl mb-2" aria-hidden>🎉</div>
        <p className={`${big} font-medium mb-1`}>Lesson finished!</p>
        <p className="text-sm text-ink-2 mb-3">You got {right} of {lesson.results.length} ideas. Curio will remind you to review them.</p>
        <div className="mb-4"><StarsBadge big /></div>
        <div className="flex gap-2 justify-center">
          <button className="curio-btn" onClick={backToChat}>Ask questions</button>
          <button className="curio-btn curio-btn-primary" onClick={() => { setLesson(null); setContent(null); }}>Next lesson</button>
        </div>
      </div>
    );
  }

  const pictures = content ? citedPages(content.lesson).flatMap((p) => (figureFor(p) ? [{ page: p, src: figureFor(p)! }] : [])).slice(0, 2) : [];
  const progress = `Idea ${lesson.index + 1} of ${lesson.queue.length}`;

  function choose(i: number): void {
    if (!lesson || !content || picked !== null) return;
    setPicked(i);
    const correct = i === content.check.correctIndex;
    const next = answer(lesson, correct);
    const done = newResult(lesson, next);
    if (done) {
      void recordConcepts([done]);
      earnStars(done.score >= 1 ? 2 : done.score > 0 ? 1 : 0);
    }
    setLesson(next);
  }

  // Leaving feedback for "done" finishes the lesson: counted once, for badges.
  function next(): void {
    if (!lesson) return;
    const after = advance(lesson);
    if (after.phase === 'done' && lesson.phase !== 'done') countEvent('lessons');
    setLesson(after);
  }

  return (
    <div className="curio-card p-5">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-[11px] text-ink-3 uppercase tracking-wide">{progress}{attempt === 2 ? ' · another way' : ''}</span>
        <span className="ml-auto"><StarsBadge big={kidMode} /></span>
      </div>
      <h2 className={`${kidMode ? 'text-lg' : 'text-base'} font-medium mb-2`}>{concept?.name}</h2>

      {loading && <p className="text-sm text-ink-3 italic">Curio is getting your lesson ready…</p>}
      {failed && !loading && (
        <div className="text-sm text-amber-ink">
          Curio couldn't prepare this part just now.
          <div className="flex gap-2 mt-2">
            <button className="curio-btn" onClick={() => void load()}>Try again</button>
            <button className="curio-btn" onClick={() => setLesson(advance({ ...lesson, phase: 'feedback', lastCorrect: true }))}>Skip this idea</button>
          </div>
        </div>
      )}

      {content && (lesson.phase === 'teach' || lesson.phase === 'check' || lesson.phase === 'feedback') && (
        <div className={`${big} leading-relaxed`}>
          <Rendered text={content.lesson} />
          {pictures.map((p) => (
            <img key={p.page} src={p.src} alt={`Page ${p.page} of your chapter`} className="mt-3 w-full max-h-72 object-contain rounded border border-line bg-white" />
          ))}
        </div>
      )}

      {content && lesson.phase === 'teach' && (
        <div className="flex gap-2 mt-4">
          {canSpeak() && <button className="curio-btn" onClick={() => speak(content.lesson, settings.language, settings.ageBand)}>Read it to me</button>}
          <button className="curio-btn curio-btn-primary" onClick={() => setLesson(toCheck(lesson))}>I'm ready for a question</button>
        </div>
      )}

      {content && (lesson.phase === 'check' || lesson.phase === 'feedback') && (
        <div className="mt-5 border-t border-line pt-4">
          <p className={`${big} font-medium mb-3`}><Rendered text={content.check.question} /></p>
          <div className="flex flex-col gap-2">
            {content.check.choices.map((choice, i) => {
              const state = picked === null ? '' : i === content.check.correctIndex ? 'border-sage bg-sage-tint' : i === picked ? 'border-red-line bg-red-tint' : 'opacity-60';
              return (
                <button key={i} className={`text-left px-3 py-2.5 border border-line rounded-lg ${big} ${state}`} disabled={picked !== null} onClick={() => choose(i)}>
                  <Rendered text={choice} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {content && lesson.phase === 'feedback' && (
        <div className="mt-4" role="status">
          <p className={`${big} ${lesson.lastCorrect ? 'text-sage-deep' : 'text-amber-ink'} mb-1`}>
            {lesson.lastCorrect ? 'Yes! That’s right. ⭐' : attempt === 1 ? 'Not quite — let’s look at it another way.' : 'Not quite. Here’s why, and we’ll come back to it in a review.'}
          </p>
          {content.check.explanation && <p className="text-sm text-ink-2"><Rendered text={content.check.explanation} /></p>}
          <button className="curio-btn curio-btn-primary mt-3" onClick={next}>
            {lesson.lastCorrect === false && attempt === 1 ? 'Explain it another way' : lesson.index + 1 >= lesson.queue.length ? 'Finish' : 'Next idea'}
          </button>
        </div>
      )}
    </div>
  );
}
