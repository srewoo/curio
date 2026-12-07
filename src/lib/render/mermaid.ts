// Dynamically load Mermaid to avoid blocking the initial extension load.
// Once imported, initialize it with child-safe neutral theme configurations.
let mermaidPromise: Promise<any> | null = null;

// Matches the CSS theme rules in globals.css.
export function isDarkTheme(): boolean {
  if (typeof document === 'undefined') return false;
  const chosen = document.documentElement.dataset.theme;
  if (chosen === 'dark') return true;
  if (chosen === 'light') return false;
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

export function loadMermaid(): Promise<any> {
  mermaidPromise ??= import('mermaid').then((m) => m.default);
  // Re-initialized per use so diagrams follow a theme change.
  return mermaidPromise.then((mermaid) => {
    mermaid.initialize({
      startOnLoad: false,
      theme: isDarkTheme() ? 'dark' : 'neutral',
      // Diagrams come from the AI, so they get no click handlers or raw HTML labels.
      securityLevel: 'strict',
      fontFamily: 'system-ui, -apple-system, sans-serif',
    });
    return mermaid;
  });
}
