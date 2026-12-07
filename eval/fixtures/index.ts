import type { PageExtract } from '@/types/session';
import { BIOLOGY_PAGES } from './biology';
import { FRACTIONS_PAGES } from './fractions';
import { HISTORY_PAGES } from './history';
import { WATER_CYCLE_PAGES } from './water-cycle';

export type ChapterId = 'water-cycle' | 'fractions' | 'history' | 'biology';

export const CHAPTERS: Readonly<Record<ChapterId, readonly PageExtract[]>> = {
  'water-cycle': WATER_CYCLE_PAGES,
  fractions: FRACTIONS_PAGES,
  history: HISTORY_PAGES,
  biology: BIOLOGY_PAGES,
};
