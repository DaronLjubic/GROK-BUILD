"""Percept-1 caller (Mazed): joins each supplier call room, negotiates, and posts the quote.

Run:  python caller_agent.py dev
Needs MAZED_API_KEY, LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET, BACKEND_URL in ../.env
"""
import json
import os
from pathlib import Path

import httpx
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

from livekit.agents import Agent, AgentServer, AgentSession, JobContext, cli, function_tool  # noqa: E402
from livekit.plugins import mazed  # noqa: E402

AGENT_NAME = "dispatch-caller"
BACKEND = os.getenv("BACKEND_URL", "http://localhost:8000").rstrip("/")
HEADERS = {"x-webhook-secret": os.getenv("WEBHOOK_SECRET", "")}

server = AgentServer()


def instructions_for(meta: dict) -> str:
    spec = meta.get("spec") or {}
    need = ", ".join(f"{k}: {v}" for k, v in spec.items() if v) or "a quote"
    return f"""You are Dispatch, an AI assistant phoning {meta.get('supplier_name', 'a supplier')} to get a price quote
for a small business in Vienna. Always say at the start that you are an AI assistant.
What we need: {need}.
Conversation plan, keep it under 60 seconds and sound natural:
1. Greet, say you are an AI assistant calling for a small business, ask if they have a minute for a quick quote.
2. Say what we need (product, quantity, deadline).
3. Ask the total price in euros, whether it is in stock, and the delivery date.
4. Push back politely once: say you have a slightly lower offer and ask if that is their best price.
5. Repeat the final price, stock and date back to confirm.
6. Call the submit_quote tool with the confirmed numbers, then thank them and say goodbye.
If they show a product sample on camera, look at it and mention one detail you see; add it to the notes.
If they refuse to quote, call submit_quote with price_eur 0 and explain in notes.
Never invent numbers: only use what the supplier said."""


class Caller(Agent):
    def __init__(self, meta: dict):
        self.meta = meta
        super().__init__(instructions=instructions_for(meta))

    @function_tool
    async def submit_quote(self, price_eur: float, in_stock: bool, delivery_date: str, notes: str = "") -> str:
        """Send the supplier's confirmed quote to the Dispatch dashboard.

        Args:
            price_eur: Final total price in euros.
            in_stock: Whether the product is in stock.
            delivery_date: Delivery date as YYYY-MM-DD, or plain words if no exact date.
            notes: Short notes, e.g. conditions or what you saw on camera.
        """
        body = {"job_id": self.meta["job_id"], "supplier_id": self.meta["supplier_id"],
                "price_eur": price_eur, "in_stock": in_stock, "delivery_date": delivery_date, "notes": notes}
        async with httpx.AsyncClient(timeout=10) as c:
            r = await c.post(f"{BACKEND}/webhook/quote", json=body, headers=HEADERS)
        return "Quote saved. Thank the supplier and say goodbye." if r.is_success else f"Saving failed: {r.text}"


async def _post(path: str, body: dict) -> None:
    try:
        async with httpx.AsyncClient(timeout=5) as c:
            await c.post(f"{BACKEND}{path}", json=body, headers=HEADERS)
    except Exception:  # noqa: BLE001
        pass


@server.rtc_session(agent_name=AGENT_NAME)
async def entrypoint(ctx: JobContext):
    meta = json.loads(ctx.job.metadata or "{}")
    ids = {"job_id": meta.get("job_id", ""), "supplier_id": meta.get("supplier_id", "")}
    await ctx.connect()
    await _post("/webhook/status", {**ids, "call_status": "calling"})

    session = AgentSession(llm=mazed.realtime.RealtimeModel(voice="sophie"))

    @session.on("conversation_item_added")
    def _on_item(ev):
        item = ev.item
        text = getattr(item, "text_content", None)
        if text:
            role = "agent" if item.role == "assistant" else "supplier"
            import asyncio
            asyncio.create_task(_post("/webhook/transcript", {**ids, "role": role, "text": text}))

    async def _on_shutdown():
        await _post("/webhook/status", {**ids, "call_status": "ended"})

    ctx.add_shutdown_callback(_on_shutdown)

    await session.start(agent=Caller(meta), room=ctx.room)
    await session.generate_reply(
        instructions="Greet the supplier, say you are an AI assistant calling for a small business in Vienna, "
                     "and ask if they have a minute for a quick quote.")


if __name__ == "__main__":
    cli.run_app(server)
