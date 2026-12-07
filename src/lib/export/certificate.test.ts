import { describe, expect, it } from 'vitest';
import { certificateHtml } from './certificate';

describe('certificateHtml', () => {
  it('escapes every user-supplied string', () => {
    const html = certificateHtml({ chapterTitle: '<script>x</script>', ideas: ['a & b'], masteredAt: new Date(2026, 0, 2), name: '"Sam"' });
    expect(html).not.toContain('<script>x');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('a &amp; b');
    expect(html).toContain('&quot;Sam&quot;');
  });
  it('leaves a blank line for the name when none is given', () => {
    expect(certificateHtml({ chapterTitle: 'Fractions', ideas: [], masteredAt: new Date() })).toContain('class="name">&nbsp;');
  });
});
