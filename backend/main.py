"""Dispatch backend: FastAPI app with jobs, live events (SSE), webhooks and the call page."""
import asyncio
import json
import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

from fastapi import FastAPI, Header, HTTPException, Request  # noqa: E402
from fastapi.responses import FileResponse, StreamingResponse  # noqa: E402
from pydantic import BaseModel  # noqa: E402

import agent  # noqa: E402
import calls  # noqa: E402
import state  # noqa: E402

app = FastAPI(title="Dispatch")
WEB = Path(__file__).resolve().parent.parent / "web"


def _check_secret(secret: str | None) -> None:
    expected = os.getenv("WEBHOOK_SECRET")
    if expected and secret != expected:
        raise HTTPException(401, "bad webhook secret")


def _job(job_id: str) -> dict:
    job = state.JOBS.get(job_id)
    if not job:
        raise HTTPException(404, "unknown job")
    return job


class JobIn(BaseModel):
    request: str


@app.get("/health")
def health():
    return {"ok": True, "livekit": calls.livekit_ready(), "simulated_calls": calls.simulate(),
            "grok_key": bool(os.getenv("XAI_API_KEY"))}


@app.post("/jobs")
async def create_job(body: JobIn):
    job = state.new_job(body.request.strip())
    asyncio.create_task(agent.run_job(job["id"]))
    return {"job_id": job["id"]}


@app.get("/jobs/{job_id}")
def get_job(job_id: str):
    return state.public_job(_job(job_id))


@app.get("/events")
async def events(job: str, request: Request):
    j = _job(job)

    async def stream():
        q = state.subscribe(job)
        try:
            for ev in list(j["events"]):  # replay history first
                yield f"data: {json.dumps(ev)}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    ev = await asyncio.wait_for(q.get(), timeout=15)
                    yield f"data: {json.dumps(ev)}\n\n"
                except asyncio.TimeoutError:
                    yield ": ping\n\n"
        finally:
            state.unsubscribe(job, q)

    return StreamingResponse(stream(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


class QuoteIn(BaseModel):
    job_id: str
    supplier_id: str
    price_eur: float
    in_stock: bool = True
    delivery_date: str = ""
    notes: str = ""


@app.post("/webhook/quote")
def webhook_quote(q: QuoteIn, x_webhook_secret: str | None = Header(default=None)):
    _check_secret(x_webhook_secret)
    job = _job(q.job_id)
    sup = state.get_supplier(job, q.supplier_id)
    if not sup:
        raise HTTPException(404, "unknown supplier")
    calls.record_quote(job, sup, q.model_dump(exclude={"job_id", "supplier_id"}))
    return {"ok": True}


class TranscriptIn(BaseModel):
    job_id: str
    supplier_id: str
    role: str
    text: str


@app.post("/webhook/transcript")
def webhook_transcript(t: TranscriptIn, x_webhook_secret: str | None = Header(default=None)):
    _check_secret(x_webhook_secret)
    job = _job(t.job_id)
    sup = state.get_supplier(job, t.supplier_id)
    if sup:
        sup["transcript"].append({"role": t.role, "text": t.text})
        state.emit(t.job_id, "transcript", supplier_id=t.supplier_id, role=t.role, text=t.text)
    return {"ok": True}


class StatusIn(BaseModel):
    job_id: str
    supplier_id: str
    call_status: str  # calling | ended


@app.post("/webhook/status")
def webhook_status(s: StatusIn, x_webhook_secret: str | None = Header(default=None)):
    _check_secret(x_webhook_secret)
    job = _job(s.job_id)
    sup = state.get_supplier(job, s.supplier_id)
    if not sup:
        return {"ok": False}
    if s.call_status == "calling":
        sup["call_status"] = "calling"
        state.emit(s.job_id, "call_connected", supplier_id=s.supplier_id)
    elif s.call_status == "ended" and sup["call_status"] != "quoted":
        sup["call_status"] = "failed"
        state.emit(s.job_id, "call_ended", supplier_id=s.supplier_id, call_status="failed")
        state.check_quotes_done(job)
    return {"ok": True}


@app.get("/api/call-token")
def call_token(job: str, supplier: str):
    j = _job(job)
    sup = state.get_supplier(j, supplier)
    if not sup:
        raise HTTPException(404, "unknown supplier")
    if not calls.livekit_ready():
        raise HTTPException(503, "LiveKit is not configured")
    return {"url": os.environ["LIVEKIT_URL"], "token": calls.make_token(j, sup), "name": sup["name"]}


@app.get("/call/{job_id}/{supplier_id}")
def call_page(job_id: str, supplier_id: str):
    return FileResponse(WEB / "call.html")


@app.get("/")
def index():
    return FileResponse(WEB / "index.html")
