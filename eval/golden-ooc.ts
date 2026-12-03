import { GOLDEN_FRACTIONS } from './golden-fractions';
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

export const GOLDEN = [
  ...GOLDEN_WATER,
  ...GOLDEN_FRACTIONS,
  ...OOC_WATER,
  ...OOC_FRACTIONS,
] as const;
