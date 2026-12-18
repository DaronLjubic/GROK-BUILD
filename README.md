# Dispatch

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
