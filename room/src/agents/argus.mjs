// Argus, the hundred-eyed reviewer (name and "never marks its own work" rule from our ARGUS project).
// Argus is code. It sees only the candidate page, the parent page and the ledger, never the builder's
// prompt or reasoning (the blind-review rule from The-Orchestrator's antiSycophancy.js).
import { runLedger } from '../checks.mjs';

export function review({ ledger, html, parentHtml }) {
  const result = runLedger(ledger, html, parentHtml);
  const failed = result.checks.filter((c) => c.status === 'fail');
  return { ...result, failed };
}
