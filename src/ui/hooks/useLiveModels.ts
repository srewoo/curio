import { useCallback, useState } from 'react';
import { registerLiveModels, unifiedModels, type ModelOption, type ProviderId } from '@/config/providers';
import { loadModels } from '@/lib/llm/models/cache';
import { clearApiKey, setApiKey } from '@/lib/storage/settings-store';

export interface KeyCheck {
  readonly ok: boolean;
  readonly message: string;
}

export interface LiveModels {
  readonly models: readonly ModelOption[];
  readonly busy: boolean;
  readonly note: KeyCheck | null;
  // Load the list for the key already saved (cached for 24 h).
  readonly load: (provider: ProviderId) => Promise<void>;
  // Save a new key, confirm it works, and list the models it can use.
  readonly checkKey: (provider: ProviderId, key: string) => Promise<boolean>;
}

const describe = (n: number, live: boolean): string =>
  live ? `✓ Key works — ${n} model${n === 1 ? '' : 's'} available to it.` : '✓ Key works. Showing Curio’s built-in model list.';

export function useLiveModels(provider: ProviderId): LiveModels {
  const [, setVersion] = useState(0); // the list lives in providers.ts; bump to re-render
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<KeyCheck | null>(null);
  const bump = (): void => setVersion((v) => v + 1);

  const load = useCallback(async (p: ProviderId) => {
    setBusy(true);
    try {
      const res = await loadModels(p);
      if (!res.ok) setNote({ ok: false, message: "Couldn't load your models right now — showing Curio's built-in list." });
    } finally {
      setBusy(false);
      bump();
    }
  }, []);

  const checkKey = useCallback(async (p: ProviderId, key: string) => {
    setBusy(true);
    setNote(null);
    try {
      await setApiKey(key.trim());
      const res = await loadModels(p, { force: true });
      if (res.ok) {
        setNote({ ok: true, message: describe(res.models.length, res.source === 'live') });
        return true;
      }
      if (res.error.code === 'invalid_key') {
        await clearApiKey();
        registerLiveModels(p, []);
        setNote({ ok: false, message: 'That key was rejected by the provider.' });
        return false;
      }
      setNote({ ok: false, message: "Couldn't check the key right now. Check your connection and try again." });
      return false;
    } finally {
      setBusy(false);
      bump();
    }
  }, []);

  return { models: unifiedModels(provider), busy, note, load, checkKey };
}
