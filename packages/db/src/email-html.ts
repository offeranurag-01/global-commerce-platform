/**
 * Owner 19 Dec 2026: plain-text emails look like spam and get no replies. Every email now goes out as
 * HTML (short paragraphs, gaps, bold key points, one clear button) with a plain-text fallback.
 *
 * Templates keep writing plain text with a tiny markup:
 *   **words**            bold highlight
 *   [[Button text|url]]  on its own line: a button (text fallback "Button text: url")
 *   - item / 1. item     bullet or numbered list
 *   --                   on its own line: everything after it is the small grey footer
 * Paragraphs are separated by a blank line. Bare https links become clickable.
 */

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const BUTTON_RE = /^\[\[([^|\]]{1,80})\|(https?:\/\/[^\s\]]+)\]\]$/;
const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g;
const BRAND = '#0f766e';

/** Inline formatting for one escaped line: links, then bold. */
function inline(line: string, linkColor = BRAND): string {
  let h = esc(line);
  h = h.replace(URL_RE, (u) => `<a href="${u}" style="color:${linkColor};text-decoration:underline;word-break:break-all">${u}</a>`);
  h = h.replace(/\*\*([^*]{1,200})\*\*/g, '<strong>$1</strong>');
  return h;
}

/** The plain-text version: markup removed, buttons spelled out, footer delimiter kept as a standard "-- " line. */
export function emailPlainText(text: string): string {
  return text.split('\n').map((l) => {
    const b = l.trim().match(BUTTON_RE);
    if (b) return `${b[1]}: ${b[2]}`;
    if (l.trim() === '--') return '-- ';
    return l.replace(/\*\*([^*]{1,200})\*\*/g, '$1');
  }).join('\n');
}

function blocks(text: string, small: boolean): string {
  const color = small ? '#6b7280' : '#1f2937';
  const size = small ? '12px' : '15px';
  const p = `margin:0 0 16px;font-size:${size};line-height:1.6;color:${color}`;
  return text.trim().split(/\n\s*\n/).map((para) => {
    const lines = para.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return '';
    const btn = lines.length === 1 ? lines[0].match(BUTTON_RE) : null;
    if (btn) {
      return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 20px"><tr><td style="background:${BRAND};border-radius:8px">`
        + `<a href="${esc(btn[2])}" style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none">${esc(btn[1])}</a></td></tr></table>`;
    }
    const bullet = lines.every((l) => /^[-•] /.test(l));
    const numbered = lines.every((l) => /^\d{1,2}[.)] /.test(l));
    if (bullet || numbered) {
      const tag = numbered ? 'ol' : 'ul';
      const items = lines.map((l) => `<li style="margin:0 0 8px">${inline(l.replace(/^([-•]|\d{1,2}[.)]) /, ''))}</li>`).join('');
      return `<${tag} style="margin:0 0 16px;padding-left:22px;font-size:${size};line-height:1.6;color:${color}">${items}</${tag}>`;
    }
    // A lead-in line ending in ":" followed by list lines: paragraph + list.
    const firstList = lines.findIndex((l) => /^([-•]|\d{1,2}[.)]) /.test(l));
    if (firstList > 0 && lines.slice(firstList).every((l) => /^([-•]|\d{1,2}[.)]) /.test(l))) {
      return blocks(lines.slice(0, firstList).join('\n'), small) + blocks(lines.slice(firstList).join('\n'), small);
    }
    return `<p style="${p}">${lines.map((l) => inline(l, small ? '#6b7280' : BRAND)).join('<br>')}</p>`;
  }).join('\n');
}

/** Full HTML email from the marked-up text. */
export function emailHtml(text: string, opts: { title?: string; brand?: string } = {}): string {
  const lines = text.split('\n');
  const cut = lines.findIndex((l) => l.trim() === '--');
  const main = cut >= 0 ? lines.slice(0, cut).join('\n') : text;
  const foot = cut >= 0 ? lines.slice(cut + 1).join('\n') : '';
  const brand = esc(opts.brand ?? 'BuySense');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(opts.title ?? brand)}</title></head>`
    + `<body style="margin:0;padding:0;background:#f3f4f6">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6"><tr><td align="center" style="padding:24px 12px">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:10px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">`
    + `<tr><td style="padding:18px 28px;border-bottom:3px solid ${BRAND};font-size:20px;font-weight:700;color:${BRAND}">${brand}</td></tr>`
    + `<tr><td style="padding:24px 28px 8px">${blocks(main, false)}</td></tr>`
    + (foot.trim() ? `<tr><td style="padding:12px 28px 20px;border-top:1px solid #e5e7eb">${blocks(foot, true)}</td></tr>` : '')
    + `</table></td></tr></table></body></html>`;
}
