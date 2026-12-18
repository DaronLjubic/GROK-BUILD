"""Starting supplier calls: a LiveKit room per supplier, with the Percept-1 caller dispatched into it.

The person playing the supplier opens the call link (/call/<job>/<supplier>) on a phone or laptop.
When they join, LiveKit dispatches our caller worker (caller_agent.py) into the same room.
Without LiveKit keys, or with SIMULATE_CALLS=1, calls are simulated so the pipeline can be tested.
"""
import asyncio
import json
import os
import random

import state

AGENT_NAME = "dispatch-caller"


def livekit_ready() -> bool:
    return all(os.getenv(k) for k in ("LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"))


def simulate() -> bool:
    return os.getenv("SIMULATE_CALLS", "0") == "1" or not livekit_ready()


def room_name(job_id: str, supplier_id: str) -> str:
    return f"{job_id}-{supplier_id}"


def make_token(job: dict, sup: dict) -> str:
    from livekit import api

    meta = json.dumps({
        "job_id": job["id"],
        "supplier_id": sup["id"],
        "supplier_name": sup["name"],
        "spec": job.get("spec") or {"request": job["request"]},
    })
    token = (
        api.AccessToken(os.environ["LIVEKIT_API_KEY"], os.environ["LIVEKIT_API_SECRET"])
        .with_identity(f"supplier-{sup['id']}-{random.randint(1000, 9999)}")
        .with_name(sup["name"])
        .with_grants(api.VideoGrants(
            room_join=True,
            room=room_name(job["id"], sup["id"]),
            can_publish=True,
            can_subscribe=True,
        ))
        .with_room_config(api.RoomConfiguration(
            agents=[api.RoomAgentDispatch(agent_name=AGENT_NAME, metadata=meta)],
        ))
    )
    return token.to_jwt()


async def start_calls(job: dict, supplier_ids: list[str]) -> dict:
    base = os.getenv("PUBLIC_BASE_URL", "http://localhost:8000").rstrip("/")
    started = []
    for sid in supplier_ids[:3]:
        sup = state.get_supplier(job, sid)
        if not sup or sid in job["selected"]:
            continue
        job["selected"].append(sid)
        sup["call_status"] = "ringing"
        sup["call_url"] = f"{base}/call/{job['id']}/{sid}"
        state.emit(job["id"], "call_started", supplier_id=sid, call_url=sup["call_url"], simulated=simulate())
        if simulate():
            asyncio.create_task(_simulated_call(job, sup))
        started.append(sid)
    return {
        "started": started,
        "mode": "simulated" if simulate() else "live Percept-1 voice+video calls",
        "note": "Calls run in parallel. Quotes arrive by webhook; you will get them all in one message.",
    }


# Role cards for simulated suppliers: price, stock, days until delivery
_ROLE_CARDS = [(780, True, 2), (690, False, 6), (720, True, 3)]


async def _simulated_call(job: dict, sup: dict) -> None:
    from datetime import date, timedelta

    idx = job["selected"].index(sup["id"]) % len(_ROLE_CARDS)
    price, stock, days = _ROLE_CARDS[idx]
    await asyncio.sleep(random.uniform(1.5, 3.5))
    sup["call_status"] = "calling"
    state.emit(job["id"], "call_connected", supplier_id=sup["id"])
    product = (job.get("spec") or {}).get("product", "the order")
    lines = [
        ("agent", f"Hi, I'm an AI assistant calling for a small business in Vienna. Quick quote on {product}?"),
        ("supplier", "Sure, go ahead."),
        ("agent", "What would the total be, is it in stock, and when could you deliver?"),
        ("supplier", f"That would be {price + 60} euros. {'In stock' if stock else 'Not in stock right now'}."),
        ("agent", "We have a slightly lower offer. Is that your best price?"),
        ("supplier", f"Okay, {price} euros, delivery in {days} days."),
        ("agent", f"Great, so {price} euros, delivery in {days} days. Thank you!"),
    ]
    for role, text in lines:
        await asyncio.sleep(random.uniform(1.0, 2.2))
        sup["transcript"].append({"role": role, "text": text})
        state.emit(job["id"], "transcript", supplier_id=sup["id"], role=role, text=text)
    quote = {
        "price_eur": float(price),
        "in_stock": stock,
        "delivery_date": (date.today() + timedelta(days=days)).isoformat(),
        "notes": "simulated call",
    }
    record_quote(job, sup, quote)


def record_quote(job: dict, sup: dict, quote: dict) -> None:
    sup["quote"] = quote
    sup["call_status"] = "quoted"
    state.emit(job["id"], "quote_received", supplier_id=sup["id"], quote=quote)
    state.emit(job["id"], "call_ended", supplier_id=sup["id"], call_status="quoted")
    state.check_quotes_done(job)
