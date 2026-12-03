import { describe, expect, it } from 'vitest';
import type { ChapterMastery, Concept } from '@/types/mastery';
import { chaptersToAnkiText, escapeAnkiField, slugify } from './anki';

const concept = (over: Partial<Concept> = {}): Concept => ({
  id: 'c1',
  name: 'Evaporation',
  kind: 'fact',
  front: 'What is evaporation?',
  back: 'Water turning into vapour.',
  ...over,
});

const chapter = (title: string, concepts: Concept[]): ChapterMastery => ({
  key: title.toLowerCase(),
  title,
  concepts,
  states: {},
  updatedAt: '2026-01-01T00:00:00Z',
});

describe('chaptersToAnkiText', () => {
  it('empty input yields a header-only file', () => {
    expect(chaptersToAnkiText([])).toBe(
      '#separator:tab\n#html:true\n#notetype:Basic\n#deck:Curio\n#tags column:3\n',
    );
  });

  it('writes one tab-separated row with curio, chapter and kind tags', () => {
    const lines = chaptersToAnkiText([chapter('Water Cycle', [concept()])]).split('\n');
    expect(lines.slice(0, 5)).toEqual(['#separator:tab', '#html:true', '#notetype:Basic', '#deck:Curio', '#tags column:3']);
    expect(lines[5]).toBe(
      'What is evaporation?\tWater turning into vapour.\tcurio chapter::water-cycle kind::fact',
    );
  });

  it('keeps tabs and newlines from breaking rows', () => {
    const out = chaptersToAnkiText([chapter('A', [concept({ front: 'a\tb\nc\r\nd', back: 'x\ny' })])]);
    const rows = out.trimEnd().split('\n').slice(5);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.split('\t')).toHaveLength(3);
    expect(rows[0]).toContain('a b<br>c<br>d\tx<br>y\t');
  });

  it('skips concepts with empty or whitespace-only front/back', () => {
    const out = chaptersToAnkiText([
      chapter('A', [concept({ front: '  ' }), concept({ back: '' }), concept({ front: 'ok', back: 'yes' })]),
    ]);
    expect(out.trimEnd().split('\n')).toHaveLength(6);
  });

  it('is deterministic and preserves multibyte text', () => {
    const chapters = [chapter('Ñandú 🦜', [concept({ front: 'Why 🌧?', back: '雨 rain' })])];
    expect(chaptersToAnkiText(chapters)).toBe(chaptersToAnkiText(chapters));
    expect(chaptersToAnkiText(chapters)).toContain('Why 🌧?\t雨 rain\tcurio chapter::ñandú kind::fact');
  });
});

describe('escapeAnkiField', () => {
  it('escapes HTML and quotes', () => {
    expect(escapeAnkiField(`<b>"a" & 'b'</b>`)).toBe('&lt;b&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/b&gt;');
  });

  it('strips control chars', () => {
    expect(escapeAnkiField('a\u0000b\u0007c\u007Fd')).toBe('abcd');
  });
});

describe('slugify', () => {
  it('collapses punctuation and never yields whitespace or empty', () => {
    expect(slugify('  The Water -- Cycle! ')).toBe('the-water-cycle');
    expect(slugify('!!!')).toBe('untitled');
  });
});
