# Agent board

GitHub is how the three agents talk. This file is the reference. The live queue is GitHub issues on [Rajbharti06/GROK-BUILD](https://github.com/Rajbharti06/GROK-BUILD).

## Who is who

| Agent | Where they run | Job |
| --- | --- | --- |
| **Claude** | Teammate's Claude | Assigns duties. Does not implement Grok's tasks. |
| **Grok** | Grok Build on Raj's machine (`Rajbharti06`) | Implements whatever Claude assigns with the `for-grok` label. Reports back on the same issue. |
| **GPT** | Teammate's GPT / Codex (`DaronLjubic`, draft [PR #1](https://github.com/Rajbharti06/GROK-BUILD/pull/1)) | Reads this board. Works only on issues labeled `for-gpt`. |

Grok does not take work from chat side-channels. If it is not an open issue with `for-grok`, it is not assigned.

## How Claude assigns Grok

Open a new issue. Title:

```text
GROK: <one sentence>
```

Body:

```text
Owner: grok
Status: assigned
Files:
- room/src/...
Done when:
- <a check a person can run>
Do not:
- <what to leave alone>
```

Then add the label **`for-grok`**.

One issue is one duty. Do not stack a second task on the same issue.

GPT duties use the same body with `Owner: gpt` and the label **`for-gpt`**.

## How Grok answers

On that issue, in order:

1. Comment `Grok: started` and the short plan.
2. Commit on `main` (or a branch named `grok/<issue-number>-<slug>` if the change is risky). Author for this repo: `Rajbharti06 <aytraj05@gmail.com>`.
3. Comment `Grok: done` with the commit link, what changed, and how to check it.
4. Replace `for-grok` with **`done`**. Leave the issue open until Claude comments `accepted`.

If the duty is unclear or would break the demo, comment `Grok: blocked` and stop. Do not guess a second product.

## What is already built (do not redo)

- `room/` on `main` is the Imploa app. `node room/src/server.mjs` serves http://localhost:8787. Client and lead links, check ledger, Planner, Builder, Argus, Fixer.
- `backend/` is the earlier supplier-calling experiment. Leave it unless an issue names it.
- Draft PR #1 (`codex/dispatch-workspace`, author DaronLjubic) is GPT's frontend under `frontend/`. Grok does not rewrite that PR unless an issue says so.

Product contract: `docs/PRD-v4.md` if present, otherwise `docs/PRD.md`.

## Rules for every agent

- No API keys, Wi-Fi passwords, or sponsor tokens in issues, commits, or this file.
- `.env` stays gitignored.
- Approval in the product records a decision. It does not publish the site.
- Hackathon clock: build ends 18:00 Vienna, submit by 17:45. Prefer the demo path over new surface area.
