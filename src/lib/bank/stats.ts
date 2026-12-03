import type { ErrorKind } from '@/types/mastery';
import { isMissed, MISSED_BELOW, type BankEntry } from './bank';

// Answer analytics over a chapter's question bank. Pure and local.

export interface MissedQuestion {
  readonly id: string;
  readonly question: string;
  readonly misses: number;
  readonly tries: number;
}

export interface BankStats {
  readonly total: number;
  readonly attempted: number;
  readonly accuracy: number | null; // mean of latest scores, 0..1
  readonly missedNow: number; // latest answer was a miss
  readonly mostMissed: readonly MissedQuestion[];
  readonly errorKinds: Readonly<Partial<Record<ErrorKind, number>>>;
  readonly byConcept: Readonly<Record<string, { readonly tries: number; readonly accuracy: number }>>;
}

export function bankStats(entries: readonly BankEntry[]): BankStats {
  const tried = entries.filter((e) => e.attempts.length > 0);
  const latest = tried.map((e) => e.attempts[e.attempts.length - 1]!.score);
  const errorKinds: Partial<Record<ErrorKind, number>> = {};
  const concept: Record<string, { tries: number; sum: number }> = {};
  for (const e of tried) {
    for (const a of e.attempts) {
      if (a.errorKind && a.score < MISSED_BELOW) errorKinds[a.errorKind] = (errorKinds[a.errorKind] ?? 0) + 1;
      const cid = e.question.conceptId;
      if (!cid) continue;
      const c = (concept[cid] ??= { tries: 0, sum: 0 });
      c.tries++;
      c.sum += a.score;
    }
  }
  const mostMissed = tried
    .map((e) => ({ id: e.id, question: e.question.question, misses: e.attempts.filter((a) => a.score < MISSED_BELOW).length, tries: e.attempts.length }))
    .filter((m) => m.misses > 0)
    .sort((a, b) => b.misses - a.misses || b.tries - a.tries)
    .slice(0, 5);
  const byConcept = Object.fromEntries(Object.entries(concept).map(([k, v]) => [k, { tries: v.tries, accuracy: v.sum / v.tries }]));
  return {
    total: entries.length,
    attempted: tried.length,
    accuracy: latest.length ? latest.reduce((a, b) => a + b, 0) / latest.length : null,
    missedNow: entries.filter(isMissed).length,
    mostMissed,
    errorKinds,
    byConcept,
  };
}
