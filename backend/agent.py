"""Grok orchestrator: a tool loop that plans, researches suppliers, starts calls, then picks a winner."""
import asyncio
import json
import os

import calls
import state
import tools

SYSTEM_PROMPT = """You are Dispatch, a procurement agent for small businesses in Vienna.
Goal: get the best quote for the user's purchase request, fast.
Steps:
1) Call set_spec once with the structured request (product, quantity, city, deadline, must-haves).
2) Call find_suppliers once with a short Google Maps style query (e.g. "cardboard box supplier").
3) Call enrich_supplier for every supplier found, all in the same turn (parallel).
4) Choose the 3 suppliers most likely to deliver (rating, reviews, relevance) and call start_calls once.
Later you will receive the quotes and must call pick_winner.
Rules: the best quote is the cheapest one that meets the deadline and must-haves. If none meets the deadline,
pick the closest and say so. Give the reason in one sentence with the price and date.
Never invent suppliers, prices or dates: only use tool results. Keep any text you write very short."""


def _fn(name: str, description: str, properties: dict, required: list[str]) -> dict:
    return {"type": "function", "function": {
        "name": name, "description": description,
        "parameters": {"type": "object", "properties": properties, "required": required},
    }}


PHASE1_TOOLS = [
    _fn("set_spec", "Save the structured purchase request.", {
        "product": {"type": "string"},
        "quantity": {"type": "string"},
        "city": {"type": "string"},
        "deadline": {"type": "string", "description": "YYYY-MM-DD or plain words"},
        "must_haves": {"type": "array", "items": {"type": "string"}},
    }, ["product", "city"]),
    _fn("find_suppliers", "Search Google Maps (via Apify) for local suppliers.", {
        "query": {"type": "string", "description": "Short search query, e.g. 'packaging supplier'"},
        "city": {"type": "string"},
        "limit": {"type": "integer", "description": "Max 5"},
    }, ["query", "city"]),
    _fn("enrich_supplier", "Read the supplier's website (via Olostep) for products, minimum order, delivery area.", {
        "supplier_id": {"type": "string"},
        "product": {"type": "string"},
    }, ["supplier_id"]),
    _fn("start_calls", "Phone up to 3 suppliers in parallel with the Percept-1 voice agent to get quotes.", {
        "supplier_ids": {"type": "array", "items": {"type": "string"}},
    }, ["supplier_ids"]),
]

PICK_TOOL = _fn("pick_winner", "Choose the winning quote.", {
    "supplier_id": {"type": "string"},
    "reason": {"type": "string", "description": "One sentence with price and date"},
}, ["supplier_id", "reason"])


def _client():
    base_url = os.getenv("XAI_BASE_URL", "https://api.x.ai/v1")
    key = os.getenv("XAI_API_KEY")
    if os.getenv("LANGFUSE_PUBLIC_KEY") and os.getenv("LANGFUSE_SECRET_KEY"):
        from langfuse.openai import AsyncOpenAI  # traced drop-in
    else:
        from openai import AsyncOpenAI
    return AsyncOpenAI(api_key=key, base_url=base_url)


MODEL = lambda: os.getenv("GROK_MODEL", "grok-4.7")  # noqa: E731


async def _run_tool(job: dict, name: str, args: dict) -> dict:
    state.emit(job["id"], "tool_call", name=name, args=args)
    try:
        if name == "set_spec":
            job["spec"] = args
            state.emit(job["id"], "spec", spec=args)
            state.set_status(job["id"], "finding", "Searching for suppliers")
            return {"ok": True}
        if name == "find_suppliers":
            return await tools.find_suppliers(job, args.get("query", job["request"]),
                                              args.get("city", "Vienna, Austria"), args.get("limit", 5))
        if name == "enrich_supplier":
            return await tools.enrich_supplier(job, args["supplier_id"], args.get("product", ""))
        if name == "start_calls":
            state.set_status(job["id"], "calling", "Calling suppliers")
            return await calls.start_calls(job, args.get("supplier_ids", []))
        if name == "pick_winner":
            return await tools.pick_winner(job, args["supplier_id"], args.get("reason", ""))
        return {"error": f"unknown tool {name}"}
    except Exception as e:  # noqa: BLE001
        state.emit(job["id"], "error", message=f"{name} failed: {e}")
        return {"error": str(e)}


async def _tool_loop(job: dict, client, messages: list, tools_: list, stop_after: str | None,
                     tool_choice="auto", max_steps: int = 8) -> bool:
    """Run Grok until it stops calling tools. Returns True if `stop_after` tool was called."""
    for _ in range(max_steps):
        resp = await client.chat.completions.create(
            model=MODEL(), messages=messages, tools=tools_, tool_choice=tool_choice,
        )
        msg = resp.choices[0].message
        if msg.content:
            state.emit(job["id"], "thought", text=msg.content)
        if not msg.tool_calls:
            return False
        messages.append({
            "role": "assistant",
            "content": msg.content or "",
            "tool_calls": [{"id": tc.id, "type": "function",
                            "function": {"name": tc.function.name, "arguments": tc.function.arguments}}
                           for tc in msg.tool_calls],
        })
        parsed = []
        for tc in msg.tool_calls:
            try:
                parsed.append(json.loads(tc.function.arguments or "{}"))
            except json.JSONDecodeError:
                parsed.append({})
        results = await asyncio.gather(*[_run_tool(job, tc.function.name, a)
                                         for tc, a in zip(msg.tool_calls, parsed)])
        for tc, r in zip(msg.tool_calls, results):
            messages.append({"role": "tool", "tool_call_id": tc.id, "content": json.dumps(r)})
        if stop_after and any(tc.function.name == stop_after for tc in msg.tool_calls):
            return True
        tool_choice = "auto"
    return False


async def _fallback_phase1(job: dict) -> None:
    """Deterministic path if Grok is unavailable, so the demo never dead-ends."""
    await _run_tool(job, "set_spec", {"product": job["request"], "city": "Vienna, Austria"})
    found = await _run_tool(job, "find_suppliers", {"query": job["request"], "city": "Vienna, Austria"})
    ids = [s["id"] for s in found.get("suppliers", [])]
    await asyncio.gather(*[_run_tool(job, "enrich_supplier", {"supplier_id": i}) for i in ids])
    top = sorted(job["suppliers"], key=lambda s: -(s.get("rating") or 0))[:3]
    await _run_tool(job, "start_calls", {"supplier_ids": [s["id"] for s in top]})


async def run_job(job_id: str) -> None:
    try:
        await _run_job(job_id)
    except Exception as e:  # noqa: BLE001
        state.emit(job_id, "error", message=f"Job crashed: {e}")
        state.set_status(job_id, "failed", "Something went wrong")


async def _run_job(job_id: str) -> None:
    job = state.JOBS[job_id]
    client = _client() if os.getenv("XAI_API_KEY") else None
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": f"Purchase request: {job['request']}"},
    ]
    state.set_status(job_id, "parsing", "Grok is reading the request")

    # Phase 1: plan, research, start calls
    started = False
    if client is None:
        state.emit(job_id, "error", message="No XAI_API_KEY set; running fallback plan without Grok")
    else:
        try:
            started = await _tool_loop(job, client, messages, PHASE1_TOOLS, stop_after="start_calls")
        except Exception as e:  # noqa: BLE001
            state.emit(job_id, "error", message=f"Grok unavailable ({e}); running fallback plan")
    if not job["selected"]:
        if job["suppliers"]:
            top = sorted(job["suppliers"], key=lambda s: -(s.get("rating") or 0))[:3]
            await _run_tool(job, "start_calls", {"supplier_ids": [s["id"] for s in top]})
        else:
            await _fallback_phase1(job)
        started = False

    # Phase 2: wait for quotes (webhooks), with a time limit
    timeout = float(os.getenv("CALL_TIMEOUT_SECONDS", "420"))
    try:
        await asyncio.wait_for(job["quotes_done"].wait(), timeout=timeout)
    except asyncio.TimeoutError:
        pass
    for sid in job["selected"]:
        sup = state.get_supplier(job, sid)
        if sup and sup["call_status"] not in ("quoted", "failed", "no_answer"):
            sup["call_status"] = "no_answer"
            state.emit(job_id, "call_ended", supplier_id=sid, call_status="no_answer")

    quoted = [s for s in job["suppliers"] if s.get("quote")]
    if not quoted:
        state.set_status(job_id, "failed", "No quotes came back")
        return

    # Phase 3: Grok decides
    state.set_status(job_id, "deciding", "Grok is comparing quotes")
    summary = [{"supplier_id": s["id"], "name": s["name"], "rating": s.get("rating"), **s["quote"]} for s in quoted]
    if client is not None:
        try:
            if not started:  # fresh context if phase 1 did not go through Grok
                messages = [{"role": "system", "content": SYSTEM_PROMPT},
                            {"role": "user", "content": f"Purchase request: {job['request']}"}]
            messages.append({"role": "user", "content":
                             f"Spec: {json.dumps(job.get('spec'))}\nQuotes: {json.dumps(summary)}\n"
                             "Call pick_winner now."})
            await _tool_loop(job, client, messages, [PICK_TOOL], stop_after="pick_winner",
                             tool_choice={"type": "function", "function": {"name": "pick_winner"}}, max_steps=2)
        except Exception as e:  # noqa: BLE001
            state.emit(job_id, "error", message=f"Grok decision failed ({e}); picking cheapest")
    if not job["winner"]:
        best = min(quoted, key=lambda s: s["quote"]["price_eur"])
        await tools.pick_winner(job, best["id"], f"Cheapest quote: EUR {best['quote']['price_eur']:.0f}, "
                                                 f"delivery {best['quote']['delivery_date']}.")
    state.set_status(job_id, "done", "Done")
