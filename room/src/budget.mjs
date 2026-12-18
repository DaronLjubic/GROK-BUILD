// Hard spending cap, copied from Onceshot (src/core/budget.ts) by its author.
// Every model call reserves its worst-case cost first; crossing a cap refuses the call.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export class BudgetExceeded extends Error {}

export class Budget {
  constructor(dir, perRunUsd = 2, perDayUsd = 10) {
    this.perRunUsd = perRunUsd;
    this.perDayUsd = perDayUsd;
    this.ledger = join(dir, 'spend.jsonl');
    this.spentThisRun = 0;
  }

  startRun() { this.spentThisRun = 0; }

  spentToday() {
    if (!existsSync(this.ledger)) return 0;
    const today = new Date().toISOString().slice(0, 10);
    return readFileSync(this.ledger, 'utf8').split('\n').filter(Boolean)
      .map((l) => JSON.parse(l))
      .filter((e) => e.day === today)
      .reduce((a, e) => a + e.usd, 0);
  }

  reserve(usd, what) {
    if (usd <= 0) return;
    if (this.spentThisRun + usd > this.perRunUsd) {
      throw new BudgetExceeded(`${what}: run cap $${this.perRunUsd} reached`);
    }
    if (this.spentToday() + usd > this.perDayUsd) {
      throw new BudgetExceeded(`${what}: daily cap $${this.perDayUsd} reached`);
    }
  }

  record(usd, what, provider) {
    if (usd <= 0) return;
    this.spentThisRun += usd;
    mkdirSync(dirname(this.ledger), { recursive: true });
    appendFileSync(this.ledger, JSON.stringify({ day: new Date().toISOString().slice(0, 10), ts: new Date().toISOString(), usd, what, provider }) + '\n');
  }
}
