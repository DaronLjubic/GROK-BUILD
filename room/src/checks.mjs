// The check ledger's rules. Pure functions, no I/O, no model.
// Result shape follows The-Orchestrator's quality gate: { passed, checks: [{ id, status, message }] }.
import { EDITABLE, getSection, normTime, rowText, textOf } from './html.mjs';

const ALLOWED_TAGS = new Set(['h1', 'h2', 'h3', 'p', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'a', 'button', 'span', 'strong', 'em', 'br', 'div']);

/** C0: always on. No scripts, handlers, javascript: or external URLs in the editable sections. */
export function safeMarkup(html) {
  for (const id of EDITABLE) {
    const s = getSection(html, id) ?? '';
    if (/<\s*script\b/i.test(s)) return `#${id} contains a <script>`;
    if (/\son[a-z]+\s*=/i.test(s)) return `#${id} has an on* event handler`;
    if (/javascript\s*:/i.test(s)) return `#${id} has a javascript: URL`;
    const ext = s.match(/\b(?:href|src|action)\s*=\s*["']?\s*(?!#)([^"'\s>]+)/i);
    if (ext) return `#${id} links outside the page (${ext[1].slice(0, 40)})`;
    for (const t of s.matchAll(/<\s*([a-z0-9]+)/gi)) {
      if (!ALLOWED_TAGS.has(t[1].toLowerCase())) return `#${id} uses a <${t[1]}> tag, which is not allowed`;
    }
  }
  return null;
}

export function runCheck(check, html, parentHtml) {
  const fail = (message) => ({ id: check.id, status: 'fail', message });
  const pass = (message) => ({ id: check.id, status: 'pass', message });
  const e = check.expect || {};
  switch (check.kind) {
    case 'safe_markup': {
      const why = safeMarkup(html);
      return why ? fail(why) : pass('No scripts, handlers or outside links');
    }
    case 'text_in_section': {
      const sec = getSection(html, check.section);
      if (sec == null) return fail(`#${check.section} is missing`);
      const row = rowText(sec, e.row);
      if (row == null) return fail(`No ${e.row} row in #${check.section}`);
      if (e.forbid && row.toLowerCase().includes(String(e.forbid).toLowerCase())) {
        return fail(`${e.row} still says "${row}"`);
      }
      if (!normTime(row).includes(normTime(e.value))) return fail(`${e.row} says "${row}", expected ${e.value}`);
      return pass(`${e.row} shows ${e.value}`);
    }
    case 'link_target_exists': {
      const sec = getSection(html, check.section) ?? '';
      const target = String(e.href || '').replace(/^#/, '');
      const links = [...sec.matchAll(/<a\b[^>]*href\s*=\s*["']#([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
      const link = links.find((l) => l[1] === target && (!e.label || textOf(l[2]).toLowerCase().includes(String(e.label).toLowerCase())));
      if (!link) return fail(`No "${e.label || 'link'}" link to #${target} in #${check.section}`);
      if (!new RegExp(`\\bid=["']${target}["']`).test(html)) return fail(`#${target} does not exist on the page`);
      return pass(`"${textOf(link[2])}" → #${target}`);
    }
    case 'element_exists': {
      const sec = getSection(html, check.section) ?? '';
      return textOf(sec).toLowerCase().includes(String(e.label).toLowerCase())
        ? pass(`"${e.label}" is in #${check.section}`)
        : fail(`"${e.label}" is missing from #${check.section}`);
    }
    case 'unchanged': {
      if (!parentHtml) return pass('Nothing to compare yet');
      const menuNow = textOf(getSection(html, 'menu'));
      const menuBefore = textOf(getSection(parentHtml, 'menu'));
      if (menuNow !== menuBefore) return fail('The menu changed');
      for (const day of e.rows || ['Monday']) {
        const now = rowText(getSection(html, 'hours'), day);
        const before = rowText(getSection(parentHtml, 'hours'), day);
        if (normTime(now) !== normTime(before)) return fail(`${day} changed from "${before}" to "${now}"`);
      }
      return pass('Menu and weekday hours unchanged');
    }
    default:
      return fail(`Unknown check kind ${check.kind}`);
  }
}

/** Run every active (not superseded) check in the ledger. */
export function runLedger(ledger, html, parentHtml) {
  const active = ledger.filter((c) => !c.supersededBy);
  const checks = active.map((c) => runCheck(c, html, parentHtml));
  return { passed: checks.every((c) => c.status === 'pass'), checks };
}

/** The two checks every project starts with. */
export function baseChecks() {
  return [
    { id: 'C0', from: 'system', label: 'Safe markup', kind: 'safe_markup', section: 'hero', expect: {}, locked: true },
    { id: 'U', from: 'system', label: 'Menu and weekday hours unchanged', kind: 'unchanged', section: 'menu',
      expect: { rows: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] }, locked: true },
  ];
}
