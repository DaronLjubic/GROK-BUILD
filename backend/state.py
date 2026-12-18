"""In-memory job store and per-job event bus (Server-Sent Events)."""
import asyncio
import time
import uuid

JOBS: dict[str, dict] = {}
_SUBSCRIBERS: dict[str, list[asyncio.Queue]] = {}


def new_job(request: str) -> dict:
    job_id = "job_" + uuid.uuid4().hex[:6]
    job = {
        "id": job_id,
        "request": request,
        "status": "parsing",
        "spec": None,
        "suppliers": [],
        "selected": [],
        "winner": None,
        "events": [],
        "created": time.time(),
        "quotes_done": asyncio.Event(),
    }
    JOBS[job_id] = job
    return job


def public_job(job: dict) -> dict:
    """Job without internal objects, safe to send as JSON."""
    return {k: v for k, v in job.items() if k not in ("quotes_done", "events")}


def get_supplier(job: dict, supplier_id: str) -> dict | None:
    return next((s for s in job["suppliers"] if s["id"] == supplier_id), None)


def emit(job_id: str, type_: str, **data) -> None:
    job = JOBS.get(job_id)
    if not job:
        return
    event = {"type": type_, "ts": time.time(), **data}
    job["events"].append(event)
    for q in _SUBSCRIBERS.get(job_id, []):
        q.put_nowait(event)


def subscribe(job_id: str) -> asyncio.Queue:
    q: asyncio.Queue = asyncio.Queue()
    _SUBSCRIBERS.setdefault(job_id, []).append(q)
    return q


def unsubscribe(job_id: str, q: asyncio.Queue) -> None:
    subs = _SUBSCRIBERS.get(job_id, [])
    if q in subs:
        subs.remove(q)


def set_status(job_id: str, status: str, message: str = "") -> None:
    job = JOBS[job_id]
    job["status"] = status
    emit(job_id, "status", status=status, message=message)


def check_quotes_done(job: dict) -> None:
    """Release the orchestrator once every selected supplier has a final state."""
    final = {"quoted", "no_answer", "failed"}
    selected = [get_supplier(job, sid) for sid in job["selected"]]
    if selected and all(s and s["call_status"] in final for s in selected):
        job["quotes_done"].set()
