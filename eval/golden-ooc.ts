import { GOLDEN_BIOLOGY } from './golden-biology';
import { GOLDEN_FRACTIONS } from './golden-fractions';
import { GOLDEN_HISTORY } from './golden-history';
import { build } from './golden-types';
import { GOLDEN_WATER } from './golden-water';

// Questions the chapter cannot answer: the tutor should judge them NOT grounded.
const OOC_WATER = build('water-cycle', 'wc-ooc', [
  ['out-of-chapter', 'Who won the football world cup?', []],
  ['out-of-chapter', 'How do airplanes stay in the sky?', []],
  ['out-of-chapter', 'Tell me a story about a dragon', []],
  ['out-of-chapter', 'What is the capital of Australia?', []],
]);

const OOC_FRACTIONS = build('fractions', 'fr-ooc', [
  ['out-of-chapter', 'Who painted the Mona Lisa?', []],
  ['out-of-chapter', 'What do pandas eat?', []],
  ['out-of-chapter', 'How do I make my phone battery last longer?', []],
  ['out-of-chapter', 'Which planet is the biggest?', []],
]);

const OOC_HISTORY = build('history', 'hi-ooc', [
  ['out-of-chapter', 'How do I bake chocolate chip cookies?', []],
  ['out-of-chapter', 'What is the speed of light?', []],
  ['out-of-chapter', 'Who is the best tennis player?', []],
  ['out-of-chapter', 'How many legs does a spider have?', []],
]);

const OOC_BIOLOGY = build('biology', 'bio-ooc', [
  ['out-of-chapter', 'Who was the first president of the United States?', []],
  ['out-of-chapter', 'How do I solve a quadratic equation?', []],
  ['out-of-chapter', 'What is the tallest building in the world?', []],
  ['out-of-chapter', 'Write a poem about the ocean', []],
]);

export const GOLDEN = [
  ...GOLDEN_WATER,
  ...GOLDEN_FRACTIONS,
  ...GOLDEN_HISTORY,
  ...GOLDEN_BIOLOGY,
  ...OOC_WATER,
  ...OOC_FRACTIONS,
  ...OOC_HISTORY,
  ...OOC_BIOLOGY,
] as const;
