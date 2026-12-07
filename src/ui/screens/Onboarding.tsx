import { useCallback, useEffect, useState } from 'react';
import { detectProvider, KEY_STEPS } from '@/lib/onboarding/key-detect';
import { chromeAiStatus } from '@/lib/llm/chrome-ai';
import { AGE_BANDS, LANGUAGES, PROVIDERS, defaultUnifiedModelId, unifiedModels, type ProviderId } from '@/config/providers';
import { DEFAULT_SETTINGS, type Settings } from '@/types/settings';
import { setApiKey, clearApiKey } from '@/lib/storage/settings-store';
import { callBroker } from '@/lib/llm/client';
import { useCurio } from '@/state/store';
import { Brand } from '@/ui/components/Brand';
import { ChromeAiSetup } from '@/ui/components/ChromeAiSetup';
import { useLiveModels } from '@/ui/hooks/useLiveModels';

// Adult-facing first-run setup (PRD §6.8). A grown-up provides the key; the
// child never sees this screen once a key is set.
export function Onboarding(): JSX.Element {
  const { saveSettings } = useCurio();
  const [provider, setProvider] = useState<ProviderId>(DEFAULT_SETTINGS.provider);
  const [textModel, setTextModel] = useState<string>(defaultUnifiedModelId(DEFAULT_SETTINGS.provider));
  const [key, setKey] = useState('');
  const [age, setAge] = useState<number>(DEFAULT_SETTINGS.ageBand);
  const [language, setLanguage] = useState(DEFAULT_SETTINGS.language);
  const [consented, setConsented] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [localReady, setLocalReady] = useState(false); // Chrome's on-device model
  const onLocalStatus = useCallback((ready: boolean) => setLocalReady(ready), []);
  const spec = PROVIDERS[provider];
  const onDevice = !spec.needsKey;
  const live = useLiveModels(provider);
  const [detected, setDetected] = useState<string | null>(null);
  // Can this computer run Chrome's free on-device model? Then offer it first.
  const [localPossible, setLocalPossible] = useState(false);
  useEffect(() => {
    void chromeAiStatus().then((st) => setLocalPossible(st === 'available' || st === 'downloadable' || st === 'downloading'));
  }, []);

  // Pasting a key from another provider's page switches the provider to match.
  function onKeyChange(value: string): void {
    setKey(value);
    const guess = detectProvider(value);
    if (guess && guess !== provider) {
      pickProvider(guess);
      setDetected(`That looks like a ${PROVIDERS[guess].label} key — switched the provider to match.`);
    } else if (!guess) {
      setDetected(null);
    }
  }

  // Saves the key, confirms it, and swaps the dropdown to the models it can use.
  async function checkKey(): Promise<void> {
    if (key.trim().length < 8) return setError('Please paste a valid API key.');
    setError(null);
    if (await live.checkKey(provider, key)) {
      const ids = unifiedModels(provider).map((m) => m.id);
      if (!ids.includes(textModel)) setTextModel(defaultUnifiedModelId(provider));
    }
  }

  function pickProvider(id: ProviderId): void {
    setProvider(id);
    setTextModel(defaultUnifiedModelId(id)); // reset to the provider's default model
    setConsented(false); // consent is provider-specific — re-confirm
    if (!PROVIDERS[id].needsKey) setLanguage('en'); // the on-device model is English-only
  }

  async function finish(): Promise<void> {
    setError(null);
    if (onDevice && !localReady) {
      setError("Chrome's built-in model isn't ready yet — download it first, or pick a cloud provider.");
      return;
    }
    if (!onDevice && key.trim().length < 8) {
      setError('Please paste a valid API key.');
      return;
    }
    if (!consented) {
      setError('Please confirm you consent as the parent or teacher to continue.');
      return;
    }
    setBusy(true);
    try {
      if (!onDevice) await setApiKey(key.trim());
      const next: Settings = {
        ...DEFAULT_SETTINGS,
        provider,
        ageBand: age,
        language,
        textModel,
        visionModel: textModel, // one model handles both text + vision
        consent: { provider, acceptedAt: new Date().toISOString() },
      };
      // Validate the key with a cheap no-content ping before completing (PRD §6.8).
      const res = await callBroker({ kind: 'validateKey', provider, model: next.textModel });
      if (!res.ok) {
        if (!onDevice) await clearApiKey();
        setError(res.error.code === 'invalid_key' ? 'That key was rejected by the provider.' : 'Could not verify the key. Check your connection and try again.');
        return;
      }
      await saveSettings(next);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <Brand tag="A grown-up sets this up once" />
      <h1 className="text-xl font-medium tracking-tight mb-1.5">Welcome to Curio</h1>
      <p className="text-sm text-ink-2 leading-relaxed mb-5">
        Curio becomes a private tutor for one chapter at a time. A parent or teacher adds an AI key once — it stays on
        this device and is only used with the provider you choose. Your chapter and questions are sent to that provider;
        nothing is stored on our servers. Or choose Chrome's built-in AI: no key, free, and nothing leaves this computer.
      </p>

      {localPossible && !onDevice && (
        <div className="curio-card p-4 mb-4 bg-sage-tint border-sage-line flex items-center gap-3">
          <div className="flex-1">
            <div className="text-sm font-medium">This computer can run a free AI — no key, no account</div>
            <div className="text-xs text-ink-2 mt-0.5">Chrome's built-in AI runs on this computer, English only. Good for trying Curio; a cloud provider gives better answers and pictures of scanned pages.</div>
          </div>
          <button className="curio-btn curio-btn-primary" onClick={() => pickProvider('chrome')}>Use the free option</button>
        </div>
      )}

      <div className="curio-card p-5 space-y-4">
        <Field label="AI provider" hint="Your key stays on this device.">
          <select className="curio-input min-w-[180px]" value={provider} onChange={(e) => pickProvider(e.target.value as ProviderId)}>
            {Object.values(PROVIDERS).map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
        </Field>

        <Field label="AI model" hint={onDevice ? 'Runs on this computer.' : 'Check your key to see every model it can use.'}>
          <select className="curio-input min-w-[180px]" value={textModel} onChange={(e) => setTextModel(e.target.value)}>
            {live.models.map((m) => (
              <option key={m.id} value={m.id}>{m.label}{m.estimated ? ' (price estimated)' : ''}</option>
            ))}
          </select>
        </Field>

        {onDevice ? (
          <ChromeAiSetup onStatus={onLocalStatus} />
        ) : (
          <Field label="API key" hint={<a className="text-sage-deep underline" href={spec.getKeyUrl} target="_blank" rel="noreferrer">Where do I get a key?</a>}>
            <div className="flex flex-col items-end gap-1">
              <div className="flex gap-2">
                <input
                  className="curio-input font-mono min-w-[220px]"
                  type="password"
                  placeholder="sk-…"
                  aria-label="API key"
                  value={key}
                  onChange={(e) => onKeyChange(e.target.value)}
                />
                <button className="curio-btn" disabled={live.busy || key.trim().length < 8} onClick={() => void checkKey()}>
                  {live.busy ? 'Checking…' : 'Check key'}
                </button>
              </div>
              {detected && <span role="status" className="text-xs text-sage-deep">{detected}</span>}
              {live.note && (
                <span role="status" className={`text-xs ${live.note.ok ? 'text-sage-deep' : 'text-amber-ink'}`}>{live.note.message}</span>
              )}
            </div>
          </Field>
        )}
        {!onDevice && KEY_STEPS[provider] && (
          <details className="text-xs text-ink-2 bg-paper-2 rounded-lg px-3 py-2">
            <summary className="cursor-pointer text-ink">New to API keys? Get one in 3 steps (about 5 minutes)</summary>
            <ol className="list-decimal pl-5 mt-2 space-y-1">
              {KEY_STEPS[provider]!.map((step) => <li key={step}>{step}</li>)}
            </ol>
            <p className="mt-2">
              <a className="text-sage-deep underline" href={spec.getKeyUrl} target="_blank" rel="noreferrer">Open the {spec.label} key page</a>.
              {' '}You pay the provider directly for what Curio uses. Curio stops each chapter at a spending limit you control in Settings.
            </p>
          </details>
        )}

        <Field label="Child's age" hint="Curio matches its words to this age.">
          <div className="flex gap-1.5 flex-wrap justify-end">
            {AGE_BANDS.filter((a) => a >= 6 && a <= 16).map((a) => (
              <button key={a} className={a === age ? 'curio-pill curio-pill-on' : 'curio-pill'} onClick={() => setAge(a)}>{a}</button>
            ))}
          </div>
        </Field>

        <Field
          label="Language"
          hint={onDevice ? "Chrome's built-in model answers in English only." : language === 'en' ? 'Chat and puzzles use this language.' : 'Chat and puzzles use this language. The first chapter downloads a ~120 MB multilingual reading model once.'}
        >
          <select className="curio-input min-w-[160px]" value={language} disabled={onDevice} onChange={(e) => setLanguage(e.target.value)}>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>{l.label}</option>
            ))}
          </select>
        </Field>
      </div>

      <label className="flex items-start gap-2.5 mt-5 text-xs text-ink-2 leading-relaxed cursor-pointer">
        <input
          type="checkbox"
          className="mt-0.5 accent-sage"
          checked={consented}
          onChange={(e) => setConsented(e.target.checked)}
        />
        <span>
          {onDevice ? (
            <>I'm the parent or teacher, and I consent to <b>{spec.label}</b> processing my child's uploaded chapter and questions on this computer. I've reviewed Google's{' '}</>
          ) : (
            <>I'm the parent or teacher, and I consent to <b>{spec.label}</b> processing my child's uploaded
          chapter and questions to provide tutoring. I've reviewed their{' '}</>
          )}
          <a className="text-sage-deep underline" href={spec.tosUrl} target="_blank" rel="noreferrer">terms</a> and{' '}
          <a className="text-sage-deep underline" href={spec.privacyUrl} target="_blank" rel="noreferrer">privacy policy</a>.
          Curio itself stores nothing on our servers.
        </span>
      </label>

      {error && <p className="text-sm text-amber-ink mt-3">{error}</p>}

      <div className="flex justify-end mt-5">
        <button className="curio-btn curio-btn-primary" disabled={busy || !consented} onClick={() => void finish()}>
          {busy ? (onDevice ? 'Checking…' : 'Checking key…') : 'Start learning'}
        </button>
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return (
    <div className="flex items-center justify-between gap-5">
      <div>
        <div className="text-sm text-ink">{label}</div>
        {hint && <div className="text-xs text-ink-3 mt-0.5">{hint}</div>}
      </div>
      <div className="flex justify-end">{children}</div>
    </div>
  );
}
