import type { ChapterMastery, Concept } from '@/types/mastery';

// Anki text import: tab-separated, HTML mode, tags in column 3.
const HEADER = ['#separator:tab', '#html:true', '#notetype:Basic', '#deck:Curio', '#tags column:3'];

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

// A tab or raw newline inside a field would split the row, so neutralise both.
export function escapeAnkiField(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, ' ')
    .replace(CONTROL_CHARS, '')
    .replace(/[&<>"']/g, (c) => HTML_ESCAPES[c] ?? c)
    .trim()
    .replace(/\n/g, '<br>');
}

// Tags are space-separated in Anki, so a slug must never contain whitespace.
export function slugify(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'untitled';
}

function rowFor(chapterSlug: string, concept: Concept): string | null {
  const front = escapeAnkiField(concept.front);
  const back = escapeAnkiField(concept.back);
  if (!front || !back) return null;
  const tags = `curio chapter::${chapterSlug} kind::${slugify(concept.kind)}`;
  return `${front}\t${back}\t${tags}`;
}

export function chaptersToAnkiText(chapters: readonly ChapterMastery[]): string {
  const lines: string[] = [...HEADER];
  for (const chapter of chapters) {
    const chapterSlug = slugify(chapter.title);
    for (const concept of chapter.concepts) {
      const row = rowFor(chapterSlug, concept);
      if (row) lines.push(row);
    }
  }
  return lines.join('\n') + '\n';
}
