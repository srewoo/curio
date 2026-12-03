import type { PageExtract } from '@/types/session';
import { FRACTIONS_PAGES } from './fractions';
import { WATER_CYCLE_PAGES } from './water-cycle';

export type ChapterId = 'water-cycle' | 'fractions';

export const CHAPTERS: Readonly<Record<ChapterId, readonly PageExtract[]>> = {
  'water-cycle': WATER_CYCLE_PAGES,
  fractions: FRACTIONS_PAGES,
};
