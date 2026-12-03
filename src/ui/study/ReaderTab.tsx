import { useEffect, useMemo, useRef, useState } from 'react';
import { useCurio } from '@/state/store';
import { LANGUAGES } from '@/config/providers';
import { cleanWord, defineWord, pagesFromChunks, splitSentences, translatePage, type WordMeaning } from '@/lib/reading/reading';
import { canSpeak, speak, stopSpeaking, toSpeakable } from '@/lib/speech/speak';
import { Rendered } from '@/ui/components/Rendered';
import { useSafetyGate } from '@/ui/hooks/useSafetyGate';

interface Lookup {
  readonly word: string;
  readonly meaning: WordMeaning | null;
  readonly busy: boolean;
}

// Reading mode: one page at a time; tap a word for its meaning, read the page
// aloud with the current sentence highlighted, or show a translation beside it.
export function ReaderTab(): JSX.Element {
  const { settings, vectorStore } = useCurio();
  const gate = useSafetyGate();
  const pages = useMemo(() => pagesFromChunks(vectorStore()?.all() ?? []), [vectorStore]);
  const [index, setIndex] = useState(0);
  const [target, setTarget] = useState(settings.language === 'en' ? 'hi' : 'en');
  const [translation, setTranslation] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [typed, setTyped] = useState('');
  const [speaking, setSpeaking] = useState<number | null>(null);
  const runRef = useRef(0); // bumps on every start/stop so a cancelled run can't continue

  const page = pages[index];
  const sentences = useMemo(() => splitSentences(toSpeakable(page?.text ?? '')), [page]);

  useEffect(() => {
    setTranslation(null);
    setLookup(null);
    stop();
  }, [index]);
  useEffect(() => stop, []);

  function stop(): void {
    runRef.current++;
    stopSpeaking();
    setSpeaking(null);
  }

  function readFrom(i: number, run = ++runRef.current): void {
    if (run !== runRef.current || i >= sentences.length) return setSpeaking(null);
    setSpeaking(i);
    speak(sentences[i]!, settings.language, settings.ageBand, () => readFrom(i + 1, run));
  }

  async function translate(): Promise<void> {
    if (!page) return;
    setTranslating(true);
    const t = await translatePage(settings.provider, settings.textModel, settings.ageBand, page.text, target);
    setTranslation(t && (await gate(t)) ? t : "Couldn't translate this page right now.");
    setTranslating(false);
  }

  async function define(raw: string, sentence: string): Promise<void> {
    const word = cleanWord(raw);
    if (!word) return;
    setLookup({ word, meaning: null, busy: true });
    const m = await defineWord(settings.provider, settings.textModel, settings.ageBand, settings.language, word, sentence);
    const safe = m && (await gate(`${m.meaning}\n${m.example}`)) ? m : null;
    setLookup((cur) => (cur?.word === word ? { word, meaning: safe, busy: false } : cur));
  }

  if (!page) return <p className="text-sm text-ink-2">No pages to read for this chapter.</p>;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <button className="curio-btn py-1 px-2.5 text-xs" disabled={index === 0} onClick={() => setIndex(index - 1)}>‹ Prev</button>
        <span className="text-xs text-ink-3">Page {page.page} ({index + 1} of {pages.length})</span>
        <button className="curio-btn py-1 px-2.5 text-xs" disabled={index >= pages.length - 1} onClick={() => setIndex(index + 1)}>Next ›</button>
        {canSpeak() && (
          <button className="curio-btn py-1 px-2.5 text-xs" aria-pressed={speaking !== null} onClick={() => (speaking === null ? readFrom(0) : stop())}>
            {speaking === null ? 'Read aloud' : 'Stop'}
          </button>
        )}
        <label className="ml-auto text-xs text-ink-3 flex items-center gap-1.5">
          Translate to
          <select className="curio-input py-1 text-xs" value={target} onChange={(e) => { setTarget(e.target.value); setTranslation(null); }}>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </label>
        <button className="curio-btn py-1 px-2.5 text-xs" disabled={translating} onClick={() => void translate()}>
          {translating ? 'Translating…' : 'Show translation'}
        </button>
      </div>

      <div className={`grid gap-3 ${translation ? 'md:grid-cols-2' : ''}`}>
        <div className="curio-card p-4 text-[15px] leading-relaxed" lang={settings.language}>
          {sentences.map((s, si) => (
            <span key={si} className={speaking === si ? 'bg-amber-tint rounded' : ''}>
              {s.split(/(\s+)/).map((w, wi) =>
                /\s+/.test(w) ? w : (
                  <span key={wi} className="cursor-pointer hover:underline decoration-dotted" onClick={() => void define(w, s)}>{w}</span>
                ),
              )}{' '}
            </span>
          ))}
        </div>
        {translation && (
          <div className="curio-card p-4 text-[15px] leading-relaxed bg-paper-2" lang={target}>
            <Rendered text={translation} />
          </div>
        )}
      </div>

      <form className="flex gap-2 mt-3" onSubmit={(e) => { e.preventDefault(); void define(typed, page.text.slice(0, 400)); }}>
        <input className="curio-input flex-1" placeholder="Tap a word above, or type one to look up…" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Word to look up" />
        <button className="curio-btn" disabled={!cleanWord(typed)}>Look up</button>
      </form>

      {lookup && (
        <div className="curio-card p-3.5 mt-3" role="status" aria-live="polite">
          <div className="text-sm font-semibold mb-1">{lookup.word}</div>
          {lookup.busy && <div className="text-xs text-ink-3">Looking it up…</div>}
          {!lookup.busy && !lookup.meaning && <div className="text-xs text-ink-3">Couldn't find a meaning right now.</div>}
          {lookup.meaning && (
            <>
              <div className="text-sm text-ink-2">{lookup.meaning.meaning}</div>
              {lookup.meaning.example && <div className="text-xs text-ink-3 mt-1 italic">e.g. {lookup.meaning.example}</div>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
