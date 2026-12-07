// Printable "Chapter mastered" certificate. Built as a standalone HTML document
// (all text escaped) and printed from a hidden frame — no scripts, no network.

export interface CertificateInput {
  readonly chapterTitle: string;
  readonly ideas: readonly string[]; // concept names, shown as what was learnt
  readonly masteredAt: Date;
  readonly name?: string; // typed at print time only; never stored
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function certificateHtml(c: CertificateInput): string {
  const name = c.name?.trim().slice(0, 60);
  const ideas = c.ideas.slice(0, 12).map((i) => `<li>${escapeHtml(i.slice(0, 80))}</li>`).join('');
  const date = c.masteredAt.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Certificate</title><style>
@page { size: landscape; margin: 12mm; }
body { font-family: Georgia, 'Times New Roman', serif; color: #2C2C2A; margin: 0; }
.frame { border: 10px double #5DCAA5; padding: 36px 48px; text-align: center; min-height: 150mm; box-sizing: border-box; }
.kicker { letter-spacing: .2em; text-transform: uppercase; color: #0F6E56; font-size: 14px; }
h1 { font-size: 40px; margin: 12px 0 6px; }
.name { font-size: 30px; margin: 18px 0 4px; border-bottom: 1px solid #D3C9B0; display: inline-block; min-width: 50%; padding-bottom: 4px; }
.chapter { font-size: 24px; font-style: italic; margin: 8px 0 18px; }
ul { list-style: none; padding: 0; margin: 0 auto; columns: 2; max-width: 80%; text-align: left; font-size: 15px; }
li::before { content: '✓ '; color: #0F6E56; }
.foot { margin-top: 26px; font-size: 13px; color: #6B6558; }
</style></head><body><div class="frame">
<div class="kicker">Curio certificate</div>
<h1>Chapter mastered! 🏆</h1>
<div>This certifies that</div>
<div class="name">${name ? escapeHtml(name) : '&nbsp;'}</div>
<div>has mastered every idea in</div>
<div class="chapter">${escapeHtml(c.chapterTitle.slice(0, 120))}</div>
${ideas ? `<ul>${ideas}</ul>` : ''}
<div class="foot">${escapeHtml(date)} · Each idea answered correctly at least 3 times</div>
</div></body></html>`;
}

// Print an HTML document via a hidden iframe (the user picks printer or PDF).
export function printHtml(html: string): void {
  const frame = document.createElement('iframe');
  frame.style.position = 'fixed';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  frame.setAttribute('aria-hidden', 'true');
  frame.srcdoc = html;
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 1000);
  };
  document.body.appendChild(frame);
}
