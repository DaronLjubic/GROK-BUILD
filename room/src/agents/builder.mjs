// Builder: rewrites only the #hero and #hours sections to meet the approved checks.
import { askJSON } from '../llm.mjs';
import { wrapUntrusted } from '../untrusted.mjs';
import { EDITABLE, getSection, setSection } from '../html.mjs';

export const BUILDER_RULES = `Rules:
1. Return ONLY JSON: {"sections":{"hours":"<inner html>","hero":"<inner html>"}}. Include only sections you change.
2. Return the full INNER html of each section you change (everything between <section> and </section>).
3. Allowed tags: h1 h2 h3 p table tr th td a button span strong em br div. Allowed attribute: href on <a>, and it must start with "#".
4. No script, no on* attributes, no javascript: URLs, no http links, no images, no style attributes.
5. Do not change any row or text the tasks do not mention. Keep Monday–Saturday hours exactly as they are.
6. A "Reserve a table" control must be <a href="#booking">Reserve a table</a> so it works without scripts.`;

const SYSTEM = `You are the Builder agent in Dispatch. You edit a café website, one or two sections at a time, to satisfy checks that code will verify.\n${BUILDER_RULES}`;

/** Deterministic edit used offline and as the last-resort repair. */
export function templateBuild(html, checks) {
  let out = html;
  for (const c of checks) {
    const e = c.expect || {};
    if (c.kind === 'text_in_section') {
      const sec = getSection(out, 'hours');
      const re = new RegExp(`(<tr>\\s*<th>${e.row}</th>\\s*<td>)([\\s\\S]*?)(</td>)`, 'i');
      out = setSection(out, 'hours', re.test(sec) ? sec.replace(re, `$1${e.value}$3`) : sec.replace('</table>', `<tr><th>${e.row}</th><td>${e.value}</td></tr></table>`));
    } else if (c.kind === 'link_target_exists') {
      const sec = getSection(out, c.section);
      if (!new RegExp(`href=["']${e.href}["']`).test(sec)) out = setSection(out, c.section, `${sec}<a href="${e.href}">${e.label}</a>`);
    } else if (c.kind === 'element_exists') {
      const sec = getSection(out, c.section);
      if (!sec.toLowerCase().includes(String(e.label).toLowerCase())) out = setSection(out, c.section, `${sec}<p>${e.label}</p>`);
    }
  }
  return out;
}

export function applySections(html, sections) {
  let out = html;
  for (const [id, inner] of Object.entries(sections || {})) {
    if (!EDITABLE.includes(id) || typeof inner !== 'string') continue;
    out = setSection(out, id, inner.trim());
  }
  return out;
}

/** @returns {Promise<{html: string, source: string, error?: string, touched: string[]}>} */
export async function build({ html, tasks, checks, comments = [], budget }) {
  const user = [
    'Tasks approved by the lead:', JSON.stringify(tasks.map((t) => ({ text: t.text, section: t.section }))), '',
    'Checks the result must pass:', JSON.stringify(checks.map((c) => ({ id: c.id, kind: c.kind, section: c.section, expect: c.expect }))), '',
    comments.length ? `Client comments to address:\n${comments.map((k) => wrapUntrusted('client comment', k.text)).join('\n')}\n` : '',
    'Current #hero inner html:', getSection(html, 'hero'), '',
    'Current #hours inner html:', getSection(html, 'hours'),
  ].join('\n');
  try {
    const out = await askJSON(SYSTEM, user, { budget, what: 'Builder', maxTokens: 2500 });
    const touched = Object.keys(out.sections || {}).filter((k) => EDITABLE.includes(k));
    if (!touched.length) throw new Error('Grok changed no sections');
    return { html: applySections(html, out.sections), source: 'grok', touched };
  } catch (e) {
    return { html: templateBuild(html, checks), source: 'offline template', error: e.message, touched: [...new Set(checks.map((c) => c.section))] };
  }
}
