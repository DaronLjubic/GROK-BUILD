# How we used Grok Build

Fill this in as the work happens. The submission form asks how the team used Grok Build, and this file is the answer. Only write what actually happened.

## Task: stale-approval guard

**Where:** `room/src/room.mjs`, the `staleGuard(action)` method (it is currently a stub marked `TODO(Grok Build)`), plus a new `room/src/room.test.mjs`.

**What it must do:**

- If an `approve_version`, `approve_plan` or `dispatch_comment` action carries `seenVersion` that is not `room.current`, throw `new HttpError(409, "There's a newer version (vN). Review it first.", this.snapshot())` and change nothing.
- Comments on older versions stay allowed on purpose (they are pinned to a version).
- A second `approve_plan` while `building` is true returns 409 (`busyGuard` already does this; cover it with a test).

**Tests to cover (`node --test room/src/room.test.mjs`):**

1. Approve the current version → 200, approval stored.
2. Approve an older version → 409, approvals unchanged, room unchanged.
3. Comment on an older version → allowed.
4. `approve_plan` while a build runs → 409.

Tip: build the room in a temp data dir with `new Room('test', mkdtempSync(...))` and set `MOCK=true`, so no key or network is needed.

## Record

- **Prompt we gave Grok Build:**
- **What it changed (diff summary):**
- **Test output:**
- **What a human fixed afterwards:**
- **Time taken:**

## Other Grok use

The live Planner, Builder and Fixer agents call Grok through xAI's API (`room/src/llm.mjs`). That's separate from Grok Build, the tool we used to write code.
