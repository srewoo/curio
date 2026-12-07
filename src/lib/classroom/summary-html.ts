import { escapeHtml } from '@/lib/export/certificate';
import type { ClassSummary, StudentStatus } from './results';

const STATUS: Readonly<Record<StudentStatus, string>> = { strong: 'Strong', 'getting-there': 'Getting there', 'needs-help': 'Needs help' };
export const statusLabel = (s: StudentStatus): string => STATUS[s];

// Printable class summary (all text escaped — results files are untrusted).
export function classSummaryHtml(s: ClassSummary, now: Date): string {
  const students = s.students
    .map((r) => `<tr><td>${escapeHtml(r.nickname)}</td><td>${r.percent}%</td><td>${r.missed}</td><td>${STATUS[r.status]}</td></tr>`)
    .join('');
  const questions = s.questions
    .map(
      (q) =>
        `<tr><td>${q.index + 1}</td><td>${escapeHtml(q.question)}</td><td>${q.percentRight}%</td><td>${escapeHtml(q.missedBy.join(', ') || '—')}</td><td>${q.commonError ?? ''}</td></tr>`,
    )
    .join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Class summary</title><style>
body { font-family: -apple-system, Segoe UI, Roboto, sans-serif; color: #2C2C2A; margin: 16mm; font-size: 13px; }
h1 { font-size: 20px; margin: 0 0 4px; } h2 { font-size: 15px; margin: 20px 0 6px; }
table { border-collapse: collapse; width: 100%; } th, td { border: 1px solid #D3C9B0; padding: 4px 6px; text-align: left; vertical-align: top; }
th { background: #F4F0E7; } .meta { color: #6B6558; }
</style></head><body>
<h1>Class summary · ${escapeHtml(s.chapterTitle)}</h1>
<div class="meta">${s.students.length} students · printed ${escapeHtml(now.toLocaleDateString())}</div>
<h2>Students (needs help first)</h2>
<table><tr><th>Nickname</th><th>Score</th><th>Missed</th><th>Status</th></tr>${students}</table>
<h2>Questions (hardest first)</h2>
<table><tr><th>#</th><th>Question</th><th>Right</th><th>Missed by</th><th>Usual mistake</th></tr>${questions}</table>
</body></html>`;
}
