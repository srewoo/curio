import { describe, expect, it } from 'vitest';
import type { ChapterMastery, ConceptState } from '@/types/mastery';
import { escapeIcsText, foldLine, reviewCalendar } from './ics';

const now = new Date('2026-03-10T15:30:45Z');
const state = (dueAt: string | null): ConceptState => ({ attempts: [], step: 0, dueAt });

function chapter(title: string, items: Array<[string, string | null]>): ChapterMastery {
  return {
    key: title,
    title,
    concepts: items.map(([name], i) => ({ id: `${title}-${i}`, name, kind: 'fact', front: 'f', back: 'b' })),
    states: Object.fromEntries(items.map(([, due], i) => [`${title}-${i}`, state(due)])),
    updatedAt: '2026-03-01T00:00:00Z',
  };
}

const events = (ics: string): string[] => ics.split('BEGIN:VEVENT').slice(1);
const unfold = (ics: string): string => ics.replace(/\r\n /g, '');

describe('reviewCalendar', () => {
  it('empty input still yields a valid calendar', () => {
    expect(reviewCalendar([], now)).toBe(
      'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Curio//Review Schedule//EN\r\nCALSCALE:GREGORIAN\r\nEND:VCALENDAR\r\n',
    );
  });

  it('uses CRLF only and no bare LF', () => {
    const ics = reviewCalendar([chapter('A', [['x', '2026-03-12T00:00:00Z']])], now);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/\n/);
  });

  it('groups concepts by UTC due day with stable UIDs and date values', () => {
    const ics = unfold(
      reviewCalendar(
        [chapter('A', [['x', '2026-03-12T01:00:00Z'], ['y', '2026-03-12T23:00:00Z'], ['z', '2026-03-15T08:00:00Z']])],
        now,
      ),
    );
    const evs = events(ics);
    expect(evs).toHaveLength(2);
    expect(evs[0]).toContain('UID:curio-review-20260312@curio.local');
    expect(evs[0]).toContain('DTSTART;VALUE=DATE:20260312');
    expect(evs[0]).toContain('DTEND;VALUE=DATE:20260313');
    expect(evs[0]).toContain('SUMMARY:Curio review: 2 cards');
    expect(evs[1]).toContain('SUMMARY:Curio review: 1 card\r\n');
    const later = reviewCalendar([chapter('B', [['q', '2026-03-12T05:00:00Z']])], new Date('2026-03-11T00:00:00Z'));
    expect(later).toContain('UID:curio-review-20260312@curio.local');
  });

  it('puts overdue concepts on today, merged with today-due ones', () => {
    const ics = unfold(
      reviewCalendar([chapter('A', [['old', '2026-02-01T00:00:00Z'], ['now', '2026-03-10T22:00:00Z']])], now),
    );
    const evs = events(ics);
    expect(evs).toHaveLength(1);
    expect(evs[0]).toContain('DTSTART;VALUE=DATE:20260310');
    expect(evs[0]).toContain('SUMMARY:Curio review: 2 cards');
  });

  it('skips null/invalid dueAt and sets DTSTAMP from now in UTC', () => {
    const ics = reviewCalendar([chapter('A', [['x', null], ['y', 'garbage']])], now);
    expect(events(ics)).toHaveLength(0);
    const withOne = reviewCalendar([chapter('A', [['x', '2026-03-11T00:00:00Z']])], now);
    expect(withOne).toContain('DTSTAMP:20260310T153045Z');
  });

  it('respects the days window (inclusive) and defaults to 60', () => {
    const c = chapter('A', [['in', '2026-03-15T00:00:00Z'], ['out', '2026-03-16T00:00:00Z']]);
    expect(events(reviewCalendar([c], now, { days: 5 }))).toHaveLength(1);
    expect(events(reviewCalendar([c], now, { days: 6 }))).toHaveLength(2);
    const far = chapter('A', [['in', '2026-05-09T00:00:00Z'], ['out', '2026-05-10T00:00:00Z']]);
    expect(events(reviewCalendar([far], now))).toHaveLength(1);
  });

  it('lists up to 10 names grouped by chapter then +N more', () => {
    const due = '2026-03-11T00:00:00Z';
    const a = chapter('Alpha', Array.from({ length: 8 }, (_, i): [string, string] => [`a${i}`, due]));
    const b = chapter('Beta', Array.from({ length: 5 }, (_, i): [string, string] => [`b${i}`, due]));
    const desc = unfold(reviewCalendar([a, b], now)).match(/DESCRIPTION:(.*)\r\n/)![1]!;
    expect(desc).toBe('Alpha: a0\\, a1\\, a2\\, a3\\, a4\\, a5\\, a6\\, a7\\nBeta: b0\\, b1\\n+3 more');
  });

  it('is deterministic', () => {
    const cs = [chapter('A', [['x', '2026-03-12T00:00:00Z']])];
    expect(reviewCalendar(cs, now)).toBe(reviewCalendar(cs, now));
  });

  it('escapes text values and keeps every line within 75 octets', () => {
    const ics = reviewCalendar([chapter('Math; "x", y\\z', [['é🦜'.repeat(40), '2026-03-12T00:00:00Z']])], now);
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    const flat = unfold(ics);
    expect(flat).toContain('Math\\; "x"\\, y\\\\z');
    expect(flat).toContain('é🦜'.repeat(40));
  });
});

describe('escapeIcsText', () => {
  it('escapes backslash, semicolon, comma and newlines', () => {
    expect(escapeIcsText('a\\b;c,d\r\ne\nf')).toBe('a\\\\b\\;c\\,d\\ne\\nf');
  });
});

describe('foldLine', () => {
  it('leaves short lines alone', () => {
    expect(foldLine('SUMMARY:hi')).toBe('SUMMARY:hi');
  });

  it('folds at 75 octets without splitting multibyte chars and round-trips', () => {
    const line = 'DESCRIPTION:' + '🦜é'.repeat(50);
    const folded = foldLine(line);
    const parts = folded.split('\r\n');
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75);
    for (const p of parts.slice(1)) expect(p.startsWith(' ')).toBe(true);
    expect(folded.replace(/\r\n /g, '')).toBe(line);
  });
});
