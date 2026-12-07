import { useCallback, useEffect, useState } from 'react';
import { AGE_BANDS, LANGUAGES, PROVIDERS, coerceUnifiedModelId, defaultUnifiedModelId, unifiedModels, type ProviderId } from '@/config/providers';
import type { Settings as SettingsModel } from '@/types/settings';
import { clearApiKey, setApiKey } from '@/lib/storage/settings-store';
import { callBroker } from '@/lib/llm/client';
import { useCurio } from '@/state/store';
import { Brand } from '@/ui/components/Brand';
import { ChromeAiSetup } from '@/ui/components/ChromeAiSetup';
import { useLiveModels } from '@/ui/hooks/useLiveModels';
import { PinGate } from '@/ui/components/PinGate';
import { effectiveKidMode, effectiveTutorMode, type TutorMode } from '@/types/settings';
import { hashPin } from '@/lib/util/pin';
import { clearPinLock } from '@/lib/util/pin-lock';
import { LEARNER_NOTE_MAX } from '@/lib/profile/store';

// Settings (mockup screen 5). Age, language, provider, models, API key.
export function Settings(): JSX.Element {
  const { settings, saveSettings, closeSettings, clearChapter, learnerNote, saveLearnerNote, memoryText } = useCurio();
  const [unlocked, setUnlocked] = useState(!settings.pinHash);
  const [note, setNote] = useState(learnerNote);
  const [newPin, setNewPin] = useState('');
  // One model drives both text + vision; coerce any older text-only saved value.
  const [draft, setDraft] = useState<SettingsModel>(() => {
    const model = coerceUnifiedModelId(settings.provider, settings.textModel);
    return { ...settings, textModel: model, visionModel: model };
  });
  const [newKey, setNewKey] = useState('');
  const [reConsented, setReConsented] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const spec = PROVIDERS[draft.provider];
  const onDevice = !spec.needsKey;
  const live = useLiveModels(draft.provider);
  const { load: loadLive } = live;

  // The saved key's model list (cached 24 h). Another provider needs its own key first.
  useEffect(() => {
    if (PROVIDERS[settings.provider].needsKey && draft.provider === settings.provider) void loadLive(settings.provider);
  }, [draft.provider, settings.provider, loadLive]);

  async function checkNewKey(): Promise<void> {
    if (await live.checkKey(draft.provider, newKey)) {
      setNewKey('');
      const ids = unifiedModels(draft.provider).map((m) => m.id);
      if (!ids.includes(draft.textModel)) pickModel(defaultUnifiedModelId(draft.provider));
    }
  }
  const [localReady, setLocalReady] = useState(false);
  const onLocalStatus = useCallback((ready: boolean) => setLocalReady(ready), []);
  const providerLabel = spec.label;
  // Consent is provider-specific — a provider switch requires re-confirmation.
  const needsConsent = draft.provider !== settings.consent?.provider;

  function update(patch: Partial<SettingsModel>): void {
    setDraft((d) => ({ ...d, ...patch }));
  }

  function pickModel(id: string): void {
    update({ textModel: id, visionModel: id }); // same model reads photos + answers
  }

  function pickProvider(id: ProviderId): void {
    const model = defaultUnifiedModelId(id);
    // The on-device model is English-only and can't search the web.
    const local = !PROVIDERS[id].needsKey;
    update({ provider: id, textModel: model, visionModel: model, ...(local ? { language: 'en', webSearch: false } : {}) });
  }

  async function save(): Promise<void> {
    setStatus(null);
    if (newPin && !/^\d{4,6}$/.test(newPin)) {
      setStatus('The PIN must be 4 to 6 digits.');
      return;
    }
    if (onDevice && !localReady) {
      setStatus("Chrome's built-in model isn't ready yet — download it first.");
      return;
    }
    if (needsConsent && !reConsented) {
      setStatus(`Please confirm consent for ${providerLabel} before saving.`);
      return;
    }
    if (!onDevice && newKey.trim().length >= 8) {
      await setApiKey(newKey.trim());
      const res = await callBroker({ kind: 'validateKey', provider: draft.provider, model: draft.textModel });
      if (!res.ok) {
        setStatus(res.error.code === 'invalid_key' ? 'That key was rejected.' : 'Could not verify the key.');
        return;
      }
      setNewKey('');
    }
    const consent = needsConsent
      ? { provider: draft.provider, acceptedAt: new Date().toISOString() }
      : settings.consent;
    const pinHash = newPin ? await hashPin(newPin) : draft.pinHash;
    if (note !== learnerNote) await saveLearnerNote(note);
    await saveSettings({ ...draft, consent, pinHash });
  }

  async function forgotPin(): Promise<void> {
    await clearApiKey();
    await clearPinLock();
    await saveSettings({ ...settings, pinHash: undefined });
  }

  if (!unlocked && settings.pinHash) {
    return <PinGate pinHash={settings.pinHash} onRehash={(h) => void saveSettings({ ...settings, pinHash: h })} onUnlock={() => setUnlocked(true)} onCancel={closeSettings} onForgot={forgotPin} />;
  }

  const mode = effectiveTutorMode(draft);
  const modeLabel: Record<TutorMode, string> = { hints: 'Hints first', explain: 'Full answers' };

  return (
    <div>
      <Brand title="Settings" tag="Saved on this device only" icon="settings" />

      <Row label="Age" hint="Curio will match its words to this age.">
        <div className="flex gap-1.5 flex-wrap justify-end">
          {AGE_BANDS.filter((a) => a >= 6 && a <= 16).map((a) => (
            <button key={a} className={a === draft.ageBand ? 'curio-pill curio-pill-on' : 'curio-pill'} onClick={() => update({ ageBand: a })}>{a}</button>
          ))}
        </div>
      </Row>

      <Row label="Language" hint={onDevice ? "Chrome's built-in model answers in English only." : 'Chat and puzzles will be in this language.'}>
        <select className="curio-input min-w-[160px]" value={draft.language} disabled={onDevice} onChange={(e) => update({ language: e.target.value })}>
          {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
      </Row>

      <Row label="Tutor style" hint={mode === 'hints' ? 'Guides homework with hints; shows the full answer after two tries or when asked.' : 'Explains and solves problems fully, step by step.'}>
        <div className="flex gap-1.5">
          {(['hints', 'explain'] as const).map((m) => (
            <button key={m} className={m === mode ? 'curio-pill curio-pill-on' : 'curio-pill'} onClick={() => update({ tutorMode: m })}>{modeLabel[m]}</button>
          ))}
        </div>
      </Row>

      <Row label="Appearance" hint="Dark is easier on the eyes for evening homework. “Automatic” follows this computer.">
        <div className="flex gap-1.5">
          {(['system', 'light', 'dark'] as const).map((t) => (
            <button key={t} className={(draft.theme ?? 'system') === t ? 'curio-pill curio-pill-on' : 'curio-pill'} onClick={() => update({ theme: t })}>
              {t === 'system' ? 'Automatic' : t === 'light' ? 'Light' : 'Dark'}
            </button>
          ))}
        </div>
      </Row>

      <Row label="Young-child mode" hint="Reads every answer aloud, keeps answers short, uses bigger text and puts the guided lesson first. On by default for ages 8 and under. Turn on voice input too so your child can talk instead of type.">
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" className="accent-sage" checked={effectiveKidMode(draft)} onChange={(e) => update({ kidMode: e.target.checked })} />
          On
        </label>
      </Row>

      <Row label="Voice input" hint="Speak questions instead of typing. Chrome sends the voice recording to Google to turn it into text.">
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" className="accent-sage" checked={draft.voiceInput ?? false} onChange={(e) => update({ voiceInput: e.target.checked })} />
          Allow
        </label>
      </Row>

      <Row label="Web search" hint="When a question isn't in the chapter, search the web through your AI provider. Answers are labelled and list their sources. Each search adds a small provider fee.">
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" className="accent-sage" disabled={onDevice} checked={!onDevice && (draft.webSearch ?? false)} onChange={(e) => update({ webSearch: e.target.checked })} />
          Allow
        </label>
      </Row>

      <Row label="Remember across chapters" hint="Lets the tutor know which ideas from earlier chapters were hard or already mastered. Built on this device from saved progress; the text below is exactly what the tutor is told.">
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" className="accent-sage" checked={draft.crossChapterMemory !== false} onChange={(e) => update({ crossChapterMemory: e.target.checked })} />
          Allow
        </label>
      </Row>
      {draft.crossChapterMemory !== false && (
        <pre className="text-[11px] text-ink-2 bg-paper-2 rounded-lg px-3 py-2 my-2 whitespace-pre-wrap font-sans">
          {memoryText || 'Nothing yet — this fills in as your child studies more chapters.'}
        </pre>
      )}

      <div className="py-3.5 border-b border-line">
        <div className="text-sm text-ink">About your child <span className="text-ink-3">(optional)</span></div>
        <div className="text-xs text-ink-3 mt-0.5 mb-2">
          Helps Curio pick examples and pace — e.g. "loves football, finds long paragraphs hard". Please don't include names or school. Stored only on this device.
        </div>
        <textarea
          className="curio-input w-full min-h-[64px]"
          maxLength={LEARNER_NOTE_MAX}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      <Row label="Settings PIN" hint={settings.pinHash ? 'Settings are locked. Enter a new PIN to change it.' : 'Lock Settings so only a grown-up can change them.'}>
        <div className="flex gap-2 items-center">
          <input
            className="curio-input font-mono w-[120px]"
            type="password"
            inputMode="numeric"
            placeholder="4–6 digits"
            aria-label="New settings PIN"
            maxLength={6}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
          />
          {draft.pinHash && (
            <button className="curio-btn" onClick={() => update({ pinHash: undefined })}>Remove</button>
          )}
        </div>
      </Row>

      <Row label="Model provider" hint="Your key stays on this device.">
        <select className="curio-input min-w-[160px]" value={draft.provider} onChange={(e) => pickProvider(e.target.value as ProviderId)}>
          {Object.values(PROVIDERS).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </Row>

      <Row label="AI model" hint="Reads your chapter photos and answers questions.">
        <select className="curio-input min-w-[160px]" value={draft.textModel} onChange={(e) => pickModel(e.target.value)}>
          {!live.models.some((m) => m.id === draft.textModel) && <option value={draft.textModel}>{draft.textModel}</option>}
          {live.models.map((m) => <option key={m.id} value={m.id}>{m.label}{m.estimated ? ' (price estimated)' : ''}</option>)}
        </select>
      </Row>

      {onDevice ? (
        <div className="py-3.5 border-b border-line">
          <ChromeAiSetup onStatus={onLocalStatus} />
        </div>
      ) : (
        <Row label="API key" hint={`Lets Curio use your ${providerLabel} account. It stays on this device and is sent only to ${providerLabel} — never to us.`}>
          <div className="flex gap-2">
            <input className="curio-input font-mono min-w-[200px]" type="password" placeholder="Paste a new key to replace" aria-label="New API key" value={newKey} onChange={(e) => setNewKey(e.target.value)} />
            <button className="curio-btn" disabled={live.busy || newKey.trim().length < 8} onClick={() => void checkNewKey()}>{live.busy ? 'Checking…' : 'Check key'}</button>
            <button className="curio-btn" onClick={() => void clearApiKey()}>Clear key</button>
          </div>
        </Row>
      )}
      {!onDevice && live.note && (
        <p role="status" className={`text-xs mt-1 text-right ${live.note.ok ? 'text-sage-deep' : 'text-amber-ink'}`}>{live.note.message}</p>
      )}

      {needsConsent && (
        <label className="flex items-start gap-2.5 mt-4 text-xs text-ink-2 leading-relaxed cursor-pointer">
          <input type="checkbox" className="mt-0.5 accent-sage" checked={reConsented} onChange={(e) => setReConsented(e.target.checked)} />
          <span>
            I consent to <b>{providerLabel}</b> processing my child's chapter and questions. I've reviewed their{' '}
            <a className="text-sage-deep underline" href={spec.tosUrl} target="_blank" rel="noreferrer">terms</a> and{' '}
            <a className="text-sage-deep underline" href={spec.privacyUrl} target="_blank" rel="noreferrer">privacy policy</a>.
          </span>
        </label>
      )}

      {status && <p className="text-sm text-amber-ink mt-3">{status}</p>}

      <div className="flex justify-between items-center mt-6">
        <button className="curio-btn" onClick={clearChapter}>Clear chapter</button>
        <div className="flex gap-2">
          <button className="curio-btn" onClick={closeSettings}>Cancel</button>
          <button className="curio-btn curio-btn-primary" onClick={() => void save()}>Save</button>
        </div>
      </div>
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }): JSX.Element {
  return (
    <div className="flex items-center justify-between gap-5 py-3.5 border-b border-line last:border-0">
      <div>
        <div className="text-sm text-ink">{label}</div>
        <div className="text-xs text-ink-3 mt-0.5">{hint}</div>
      </div>
      <div className="flex justify-end">{children}</div>
    </div>
  );
}
