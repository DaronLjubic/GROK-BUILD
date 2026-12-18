// End-to-end smoke test of the demo flow against a running room server.
// Usage: node room/scripts/smoke.mjs [baseUrl]
const BASE = process.argv[2] || 'http://localhost:8787';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async () => (await fetch(`${BASE}/room/cafe`, { headers: { accept: 'application/json' } })).json();
async function act(body) {
  const r = await fetch(`${BASE}/room/cafe/actions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(`${body.type}: ${r.status} ${j.error}`);
  return j;
}
async function until(fn, what, ms = 90000) {
  const t0 = Date.now();
  for (;;) {
    const s = await get();
    if (fn(s)) return s;
    if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${what}`);
    await sleep(400);
  }
}
const ok = (cond, msg) => { if (!cond) throw new Error(`FAIL: ${msg}`); console.log(`  ✓ ${msg}`); };

await act({ type: 'reset', by: 'Raj' });
console.log('1. client request');
await act({ type: 'request', by: 'Anna', text: process.env.REQ || 'Open Sundays from 09:00 to 14:00 and add a Reserve a table button that takes visitors to our booking section.' });
let s = await until((x) => x.plan?.status === 'proposed', 'plan');
ok(s.plan.tasks.length >= 2, `planner proposed ${s.plan.tasks.length} tasks (${s.plan.source})`);
console.log('2. lead approves');
await act({ type: 'approve_plan', by: 'Raj', reviewer: 'Anna', seenVersion: 0 });
s = await until((x) => !x.building && (x.current === 1 || x.plan?.status === 'failed'), 'v1');
ok(s.current === 1, 'v1 built');
ok(Object.values(s.versions[1].checks).every((v) => v === 'pass'), `v1 checks all pass: ${JSON.stringify(s.versions[1].checks)}`);
console.log('3. client comments on v1, lead dispatches');
await act({ type: 'comment', by: 'Anna', version: 1, section: 'hours', row: 'Sunday', text: 'Close at 16:00 instead.' });
s = await get();
await act({ type: 'dispatch_comment', by: 'Raj', commentId: s.comments[0].id, seenVersion: 1 });
s = await until((x) => !x.building && (x.current === 2 || x.plan?.status === 'failed'), 'v2', 120000);
ok(s.current === 2, 'v2 built');
const v2 = s.versions[2].checks;
ok(Object.values(v2).every((v) => v === 'pass'), `v2 checks all pass: ${JSON.stringify(v2)}`);
const sup = s.checks.find((c) => c.supersedes);
ok(sup && sup.change?.to?.includes('16:00'), `new check ${sup?.id} supersedes ${sup?.supersedes}: ${sup?.change?.from} → ${sup?.change?.to}`);
ok(s.comments[0].status === 'resolved' && s.comments[0].resolvedIn === 2, 'comment resolved in v2');
console.log('4. client approves v2');
s = await act({ type: 'approve_version', by: 'Anna', version: 2, seenVersion: 2 });
ok(s.approvals.at(-1)?.version === 2, 'Approved v2');
const html = await (await fetch(`${BASE}/room/cafe/v/2`)).text();
ok(/Sunday<\/th><td>[^<]*16:00/.test(html.replace(/\s+/g, '')) || /Sunday[\s\S]{0,40}16:00/.test(html), 'v2 HTML shows Sunday closing at 16:00');
ok(/href="#booking"/.test(html), 'v2 HTML keeps the booking link');
console.log('\nAll demo steps passed.');
