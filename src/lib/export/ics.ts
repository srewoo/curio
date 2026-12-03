import type { ChapterMastery } from '@/types/mastery';

const DAY_MS = 86_400_000;
const MAX_LISTED = 10;
const CRLF = '\r\n';
const FOLD_LIMIT = 75; // octets per line, RFC 5545 §3.1
const encoder = new TextEncoder();

interface ChapterBucket {
  readonly title: string;
  readonly names: string[];
}

interface DayBucket {
  count: number;
  readonly chapters: ChapterBucket[];
}

export function escapeIcsText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

// Fold by code point so a multibyte character is never split across lines.
export function foldLine(line: string): string {
  const parts: string[] = [];
  let current = '';
  let size = 0;
  for (const ch of line) {
    const bytes = encoder.encode(ch).length;
    // Continuation lines begin with a space, which counts toward the limit.
    const limit = parts.length === 0 ? FOLD_LIMIT : FOLD_LIMIT - 1;
    if (size + bytes > limit) {
      parts.push(current);
      current = '';
      size = 0;
    }
    current += ch;
    size += bytes;
  }
  parts.push(current);
  return parts.join(CRLF + ' ');
}

const pad = (n: number): string => String(n).padStart(2, '0');

function dateKey(d: Date): string {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
}

function startOfUtcDay(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function stamp(d: Date): string {
  return `${dateKey(d)}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

// Days are bucketed by the UTC date of dueAt (not local time) so the file is
// identical wherever it is generated; overdue items collapse onto today.
// The window is inclusive: today through today + `days`.
function bucketByDay(chapters: readonly ChapterMastery[], todayMs: number, days: number): Map<number, DayBucket> {
  const buckets = new Map<number, DayBucket>();
  for (const chapter of chapters) {
    for (const concept of chapter.concepts) {
      const dueAt = chapter.states[concept.id]?.dueAt;
      const due = dueAt ? Date.parse(dueAt) : NaN;
      if (Number.isNaN(due)) continue;
      const dayMs = Math.max(startOfUtcDay(new Date(due)), todayMs);
      if (dayMs > todayMs + days * DAY_MS) continue;
      const bucket = buckets.get(dayMs) ?? { count: 0, chapters: [] };
      let group = bucket.chapters.find((c) => c.title === chapter.title);
      if (!group) {
        group = { title: chapter.title, names: [] };
        bucket.chapters.push(group);
      }
      group.names.push(concept.name);
      bucket.count += 1;
      buckets.set(dayMs, bucket);
    }
  }
  return buckets;
}

function describe(bucket: DayBucket): string {
  const lines: string[] = [];
  let listed = 0;
  for (const chapter of bucket.chapters) {
    const names = chapter.names.slice(0, Math.max(0, MAX_LISTED - listed));
    if (names.length === 0) break;
    listed += names.length;
    lines.push(`${chapter.title}: ${names.join(', ')}`);
  }
  if (bucket.count > listed) lines.push(`+${bucket.count - listed} more`);
  return lines.join('\n');
}

function eventLines(dayMs: number, bucket: DayBucket, dtstamp: string): string[] {
  const start = new Date(dayMs);
  const noun = bucket.count === 1 ? 'card' : 'cards';
  return [
    'BEGIN:VEVENT',
    `UID:curio-review-${dateKey(start)}@curio.local`,
    `DTSTAMP:${dtstamp}`,
    `DTSTART;VALUE=DATE:${dateKey(start)}`,
    `DTEND;VALUE=DATE:${dateKey(new Date(dayMs + DAY_MS))}`,
    `SUMMARY:${escapeIcsText(`Curio review: ${bucket.count} ${noun}`)}`,
    `DESCRIPTION:${escapeIcsText(describe(bucket))}`,
    'TRANSP:TRANSPARENT',
    'END:VEVENT',
  ];
}

export function reviewCalendar(chapters: readonly ChapterMastery[], now: Date, opts?: { days?: number }): string {
  const days = Math.max(0, Math.floor(opts?.days ?? 60));
  const buckets = bucketByDay(chapters, startOfUtcDay(now), days);
  const dtstamp = stamp(now);
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Curio//Review Schedule//EN', 'CALSCALE:GREGORIAN'];
  for (const dayMs of [...buckets.keys()].sort((a, b) => a - b)) {
    lines.push(...eventLines(dayMs, buckets.get(dayMs) as DayBucket, dtstamp));
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join(CRLF) + CRLF;
}
