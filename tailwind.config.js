/** @type {import('tailwindcss').Config} */
// Palette lifted from design/mockups.html: warm paper + sage. Every colour is a
// CSS variable (src/styles/globals.css) so light/dark themes swap in one place.
const v = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: { DEFAULT: v('paper'), 2: v('paper-2'), 3: v('paper-3') },
        card: v('card'),
        ink: { DEFAULT: v('ink'), 2: v('ink-2'), 3: v('ink-3') },
        line: { DEFAULT: v('line'), 2: v('line-2') },
        sage: { DEFAULT: v('sage'), ink: v('sage-ink'), tint: v('sage-tint'), line: v('sage-line'), deep: v('sage-deep') },
        amber: { tint: v('amber-tint'), ink: v('amber-ink') },
        red: { tint: v('red-tint'), ink: v('red-ink'), line: v('red-line') },
        userbubble: v('userbubble'),
        userink: v('userink'),
        shell: v('shell'),
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'SF Mono', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};
