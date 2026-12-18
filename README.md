# Dispatch

**One room where a client, a project lead and AI agents agree on a change, build it and sign it off, and every client comment becomes a check that has to keep passing in every later version.**

Built at the Grok Build Hackathon Vienna (18 Dec 2026) for Imploa's "Beyond the Terminal" challenge.

**Agents:** Claude assigns work, Grok implements it, GPT takes `for-gpt` issues. The queue is GitHub issues. Read [docs/AGENT-BOARD.md](docs/AGENT-BOARD.md) before editing.

## How it works

- **Client** (`/room/cafe?as=client`) sees the café website, asks for a change, comments on a version and approves it.
- **Lead** (`/room/cafe?as=lead`) sees the same page, the brief, the plan, client comments and the agents at work.
- Both browsers update live (Server-Sent Events) and show whose turn it is.

Four agents hand work to each other in the activity feed:

| Agent | Job |
| --- | --- |
| **Planner** (Grok) | Turns a request or comment into tasks, each with a check code can test |
| **Builder** (Grok) | Rewrites only the `#hero` and `#hours` sections |
| **Argus** (code) | Runs every check in the ledger. It never sees the Builder's reasoning and a model can't overrule it |
| **Fixer** (Grok) | One targeted repair of only the failed checks |

**The check ledger.** Approved tasks and client comments become checks that live on the project, not on one version. A new closing time *supersedes* the old check (`Sunday closing time · 14:00 → 16:00 ✓`), and every other check reruns (`Booking link still works ✓`, `Menu and weekday hours unchanged ✓`, `No hidden code or outside links ✓`). Approval is blocked while any check fails, and it records a decision: it never publishes.

## Run it

Needs Node 20.12+ (no `npm install`, no dependencies).

```powershell
node room/src/server.mjs
```

Open http://localhost:8787/room/cafe?as=client and http://localhost:8787/room/cafe?as=lead side by side.

Set `XAI_API_KEY` in `.env` for Grok (`GROK_MODEL`, default `grok-4.7`). Without a key, or with `MOCK=true`, the agents use an offline template and the feed says `offline template`.

```powershell
node --test room/src/checks.test.mjs   # check ledger rules
node room/scripts/smoke.mjs            # full demo flow against a running server
```

## Safety

- Agent-written HTML is previewed in a sandboxed frame with scripts off, and Argus fails any script, event handler, `javascript:` URL or outside link.
- Client comments reach the models wrapped as untrusted data, and instruction-like text is flagged in the feed.
- API keys stay on the server and are redacted from the timeline and the live stream. Spend is capped per run and per day.

## Built from our own work

- **Onceshot:** Premium Black UI tokens, prompt-injection rule, key redaction and the spending cap.
- **The-Orchestrator** (MIT): the OpenAI-compatible model call, the planner's JSON parsing and fallback, and the fixer's "fix only what's broken" rule.
- **ARGUS:** the reviewer's name and the rule that the reviewer never grades its own work.

---

## Earlier experiment: supplier-calling agent (`backend/`)

The Python app below came first. It stays in the repo as an optional Mazed Percept-1 extra.

**An AI agent that phones suppliers for you.** Type what you need ("2,000 printed shipping boxes in Vienna by Friday"). Dispatch:

1. **Grok** turns the request into a spec and plans the work through tool calls.
2. **Apify** (Google Maps scraper) finds real local suppliers.
3. **Olostep** reads each supplier's website for products, minimum order and delivery area.
4. **Mazed Percept-1** calls 3 suppliers **at the same time** with voice and video. It says it's an AI, asks for price, stock and delivery, pushes back once on price, and can see product samples held up to the camera.
5. Quotes come back to the dashboard live. **Grok** picks the winner and gives a one-line reason.

Built at the Grok Build Hackathon Vienna, 18 Dec 2026.

## Architecture

```text
Dashboard (web/index.html) --POST /jobs--> FastAPI (backend/main.py)
        ^                                     |
        |  SSE /events                        v
        +------------------------- Grok tool loop (backend/agent.py)
                                     |  set_spec, find_suppliers (Apify),
                                     |  enrich_supplier (Olostep), start_calls, pick_winner
                                     v
                        LiveKit room per supplier  <-- supplier opens /call/<job>/<supplier>
                                     |
                        Percept-1 caller worker (backend/caller_agent.py)
                                     |  submit_quote tool --> POST /webhook/quote
                                     v
                               Dashboard updates live
```

## Run it

```powershell
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
copy .env.example .env   # then fill in keys
```

Terminal 1, backend and dashboard (http://localhost:8000):

```powershell
cd backend; ..\.venv\Scripts\uvicorn main:app --port 8000
```

Terminal 2, the Percept-1 caller worker (only needed for live calls):

```powershell
cd backend; ..\.venv\Scripts\python caller_agent.py dev
```

If Windows blocks native DLLs ("An Application Control policy has blocked this file"), run the caller in Docker, or on a Mac or Linux laptop:

```powershell
docker build -f Dockerfile.caller -t dispatch-caller .
docker run --rm --env-file .env -e BACKEND_URL=http://host.docker.internal:8000 dispatch-caller
```

Phones need HTTPS for the microphone and camera, so expose the backend with a tunnel and set `PUBLIC_BASE_URL` to the tunnel URL:

```powershell
cloudflared tunnel --url http://localhost:8000
```

### Modes

| Setting | Effect |
| --- | --- |
| No LiveKit keys, or `SIMULATE_CALLS=1` | Calls are simulated with scripted suppliers, so the full flow runs without voice |
| `MOCK_SUPPLIERS=1` or no `APIFY_TOKEN` | Uses `backend/demo/suppliers.json` instead of Apify |
| No `XAI_API_KEY` | A fallback plan runs without Grok (for testing only) |

## Demo script (3 minutes)

1. Type the request and press Go. Grok's tool calls stream into the agent log.
2. Supplier cards appear from Google Maps and are enriched from their websites.
3. Three cards start ringing. Teammates or judges open the "Answer as this supplier" links on their phones and get a real voice and video call from the AI.
4. Quotes land in the comparison table, and Grok picks the winner with a reason.

## Safety

- Every call opens with "I'm an AI assistant".
- The demo only calls teammates and judges, never real businesses.
- Keys live in `.env`, which is git-ignored.
