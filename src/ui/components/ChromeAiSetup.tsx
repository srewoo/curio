import { useEffect, useState } from 'react';
import { chromeAiStatus, prepareChromeAi, type ChromeAiStatus } from '@/lib/llm/chrome-ai';

const HELP: Readonly<Record<Exclude<ChromeAiStatus, 'available'>, string>> = {
  downloadable: 'Chrome needs to download its AI model once (a large download; Wi-Fi recommended). After that it works offline.',
  downloading: 'Chrome is downloading its AI model…',
  unavailable:
    "This computer can't run Chrome's built-in AI. It needs Windows 10/11, macOS 13+, Linux or a Chromebook Plus, " +
    'at least 22 GB of free disk space, and either a graphics card with more than 4 GB of memory or 16 GB of RAM.',
  unsupported: "This version of Chrome doesn't include built-in AI. Update to Chrome 138 or newer.",
};

// Status + one-click download for Chrome's on-device model. The download has to
// start from a click (Chrome requires user activation), hence the button.
export function ChromeAiSetup({ onStatus }: { onStatus: (ready: boolean) => void }): JSX.Element {
  const [status, setStatus] = useState<ChromeAiStatus | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void chromeAiStatus().then(setStatus);
  }, []);
  useEffect(() => {
    onStatus(status === 'available');
  }, [status, onStatus]);

  async function download(): Promise<void> {
    setFailed(false);
    setStatus('downloading');
    setProgress(0);
    const ok = await prepareChromeAi(setProgress);
    setProgress(null);
    if (!ok) setFailed(true);
    setStatus(await chromeAiStatus());
  }

  if (status === null) return <p className="text-xs text-ink-3">Checking Chrome's built-in AI…</p>;
  return (
    <div className="text-xs text-ink-2 leading-relaxed" role="status" aria-live="polite">
      {status === 'available' ? (
        <p className="text-[#0F6E56]">✓ Ready. Runs on this computer — nothing is sent to an AI company, and it's free.</p>
      ) : (
        <p>{HELP[status]}</p>
      )}
      {status === 'downloading' && progress !== null && (
        <div className="h-1.5 rounded-full bg-line overflow-hidden mt-2" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-sage" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}
      {(status === 'downloadable' || (status === 'downloading' && progress === null)) && (
        <button className="curio-btn curio-btn-primary mt-2" onClick={() => void download()}>
          {status === 'downloadable' ? 'Download the model' : 'Check again'}
        </button>
      )}
      {failed && <p className="text-amber-ink mt-1">The download didn't finish. Check your connection and free disk space, then try again.</p>}
      {status !== 'unavailable' && status !== 'unsupported' && (
        <p className="text-ink-3 mt-1.5">It answers in English only, has a short memory, and can't search the web. A cloud provider gives better answers.</p>
      )}
    </div>
  );
}
