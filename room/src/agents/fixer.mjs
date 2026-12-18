// Fixer: one targeted repair of only the failed checks ("fix only what's broken",
// from The-Orchestrator's fixAgent.js). If Grok can't fix it, the deterministic template tries.
import { askJSON } from '../llm.mjs';
import { getSection } from '../html.mjs';
import { BUILDER_RULES, applySections, templateBuild } from './builder.mjs';

const SYSTEM = `You are the Fixer agent in Dispatch. A reviewer found failing checks in a café page. Fix ONLY those failures and change nothing else.\n${BUILDER_RULES}`;

export async function fix({ html, parentHtml, failed, ledger, budget }) {
  const user = [
    'Failing checks (fix these only):', failed.map((f) => `${f.id}: ${f.message}`).join('\n'), '',
    'Check definitions:', JSON.stringify(ledger.filter((c) => failed.some((f) => f.id === c.id)).map((c) => ({ id: c.id, kind: c.kind, section: c.section, expect: c.expect }))), '',
    'Current #hero inner html:', getSection(html, 'hero'), '',
    'Current #hours inner html:', getSection(html, 'hours'),
  ].join('\n');
  try {
    const out = await askJSON(SYSTEM, user, { budget, what: 'Fixer', maxTokens: 2500 });
    return { html: applySections(html, out.sections), source: 'grok' };
  } catch (e) {
    // Start again from the last good page and apply every active check deterministically.
    const active = ledger.filter((c) => !c.supersededBy);
    return { html: templateBuild(parentHtml || html, active), source: 'offline template', error: e.message };
  }
}
