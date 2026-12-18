// Small helpers for the café page. The page is ours and flat (no nested <section>),
// so a regex per section is enough and keeps us dependency-free.

export const EDITABLE = ['hero', 'hours'];

const sectionRe = (id) => new RegExp(`(<section\\b[^>]*\\bid="${id}"[^>]*>)([\\s\\S]*?)(</section>)`, 'i');

export function getSection(html, id) {
  const m = html.match(sectionRe(id));
  return m ? m[2] : null;
}

export function setSection(html, id, inner) {
  if (!sectionRe(id).test(html)) throw new Error(`section #${id} not found`);
  return html.replace(sectionRe(id), (_, open, _old, close) => `${open}${inner}${close}`);
}

export const textOf = (html) => String(html ?? '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ')
  .replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ')
  .trim();

/** Normalise times so "9:00 - 14:00", "09:00–14:00" and "09.00—14.00" all compare equal. */
export function normTime(s) {
  return String(s ?? '')
    .replace(/[–—−]/g, '-')
    .replace(/\b(\d{1,2})[.:](\d{2})\b/g, (_, h, m) => `${h.padStart(2, '0')}:${m}`)
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Text of the table row whose header cell is `label` (e.g. "Sunday"), or null. */
export function rowText(sectionHtml, label) {
  const rows = String(sectionHtml ?? '').match(/<tr\b[\s\S]*?<\/tr>/gi) || [];
  for (const r of rows) {
    const cells = r.match(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi) || [];
    if (!cells.length) continue;
    if (textOf(cells[0]).toLowerCase() === label.toLowerCase()) {
      return textOf(cells.slice(1).join(' '));
    }
  }
  return null;
}

/** First two HH:MM times in a sentence, used by the offline template and plan fallback. */
export function extractTimes(text) {
  const out = [];
  const re = /\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\b/gi;
  let m;
  while ((m = re.exec(String(text))) && out.length < 2) {
    let h = Number(m[1]);
    const min = m[2] || '00';
    const ap = (m[3] || '').toLowerCase();
    if (!m[2] && !ap) continue; // a bare number like "2,000" is not a time
    if (h > 24) continue;
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    out.push(`${String(h).padStart(2, '0')}:${min}`);
  }
  return out;
}
