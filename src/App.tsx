import { CurioProvider, useCurio } from '@/state/store';
import { Shell } from '@/ui/components/Shell';
import { Onboarding } from '@/ui/screens/Onboarding';
import { Upload } from '@/ui/screens/Upload';
import { Ingesting } from '@/ui/screens/Ingesting';
import { Chapters } from '@/ui/screens/Chapters';
import { Chat } from '@/ui/screens/Chat';
import { Settings } from '@/ui/screens/Settings';
import { Assessment } from '@/ui/screens/Assessment';
import { Results } from '@/ui/screens/Results';
import { Dashboard } from '@/ui/screens/Dashboard';
import { Review } from '@/ui/screens/Review';
import { Study } from '@/ui/screens/Study';
import { ErrorBoundary } from '@/ui/components/ErrorBoundary';
import { BadgeToast } from '@/ui/components/BadgeToast';
import { useEffect } from 'react';
import { HOME, showsNav } from '@/lib/nav/history';

function Router(): JSX.Element {
  const { screen, openSettings, banner, canGoBack, goBack, goHome } = useCurio();
  const navOn = showsNav(screen);

  // Settings has its own back affordance; other screens show the gear.
  const showGear = screen === 'upload' || screen === 'chat';

  // Alt+← = Back, like a browser (ignored while typing in a field).
  useEffect(() => {
    if (!navOn) return;
    const onKey = (e: KeyboardEvent): void => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (e.altKey && e.key === 'ArrowLeft' && !typing && canGoBack) {
        e.preventDefault();
        goBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navOn, canGoBack, goBack]);

  return (
    <Shell
      onSettings={showGear ? openSettings : undefined}
      banner={banner}
      nav={navOn ? { canGoBack, atHome: screen === HOME, onBack: goBack, onHome: goHome } : undefined}
    >
      {screen === 'loading' && <div className="text-sm text-ink-3">Loading…</div>}
      {screen === 'onboarding' && <Onboarding />}
      {screen === 'upload' && <Upload />}
      {screen === 'ingesting' && <Ingesting />}
      {screen === 'chapters' && <Chapters />}
      {screen === 'chat' && <Chat />}
      {screen === 'assessment' && <Assessment />}
      {screen === 'results' && <Results />}
      {screen === 'settings' && <Settings />}
      {screen === 'dashboard' && <Dashboard />}
      {screen === 'review' && <Review />}
      {screen === 'study' && <Study />}
      <BadgeToast />
    </Shell>
  );
}

export function App(): JSX.Element {
  return (
    <ErrorBoundary>
      <CurioProvider>
        <Router />
      </CurioProvider>
    </ErrorBoundary>
  );
}
