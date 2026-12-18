"""Tools Grok can call: supplier search (Apify), enrichment (Olostep), winner pick."""
import json
import os
from pathlib import Path

import httpx

import state

DEMO_FILE = Path(__file__).parent / "demo" / "suppliers.json"
APIFY_ACTOR = "compass~crawler-google-places"


def _mock_mode() -> bool:
    return os.getenv("MOCK_SUPPLIERS", "0") == "1" or not os.getenv("APIFY_TOKEN")


async def _apify_search(query: str, city: str, limit: int) -> list[dict]:
    url = f"https://api.apify.com/v2/acts/{APIFY_ACTOR}/run-sync-get-dataset-items"
    payload = {
        "searchStringsArray": [query],
        "locationQuery": city,
        "maxCrawledPlacesPerSearch": limit,
        "language": "en",
    }
    async with httpx.AsyncClient(timeout=150) as client:
        r = await client.post(
            url,
            params={"timeout": 120, "maxTotalChargeUsd": 1},
            headers={"Authorization": f"Bearer {os.environ['APIFY_TOKEN']}"},
            json=payload,
        )
        r.raise_for_status()
        items = r.json()
    out = []
    for it in items[:limit]:
        out.append({
            "name": it.get("title") or "Unknown",
            "phone": it.get("phone") or it.get("phoneUnformatted") or "",
            "website": it.get("website") or "",
            "rating": it.get("totalScore") or 0,
            "reviews": it.get("reviewsCount") or 0,
            "address": it.get("address") or "",
            "category": it.get("categoryName") or "",
        })
    return out


async def find_suppliers(job: dict, query: str, city: str = "Vienna, Austria", limit: int = 5) -> dict:
    limit = max(1, min(int(limit or 5), 5))
    source = "demo data"
    places: list[dict] = []
    if not _mock_mode():
        try:
            places = await _apify_search(query, city, limit)
            source = "Apify Google Maps"
            if places:  # keep a fallback copy for the demo
                DEMO_FILE.parent.mkdir(exist_ok=True)
                DEMO_FILE.write_text(json.dumps(places, indent=2), encoding="utf-8")
        except Exception as e:  # noqa: BLE001
            state.emit(job["id"], "error", message=f"Apify failed, using saved data: {e}")
    if not places:
        places = json.loads(DEMO_FILE.read_text(encoding="utf-8"))[:limit]

    found = []
    for i, p in enumerate(places, start=len(job["suppliers"]) + 1):
        sup = {
            "id": f"sup_{i}",
            **p,
            "info": None,
            "call_status": "pending",
            "call_url": None,
            "transcript": [],
            "quote": None,
        }
        job["suppliers"].append(sup)
        state.emit(job["id"], "supplier_found", supplier=sup, source=source)
        found.append({k: sup[k] for k in ("id", "name", "rating", "reviews", "website", "address", "category")})
    return {"source": source, "suppliers": found}


async def enrich_supplier(job: dict, supplier_id: str, product: str = "") -> dict:
    sup = state.get_supplier(job, supplier_id)
    if not sup:
        return {"error": f"unknown supplier_id {supplier_id}"}
    info = {"products": "unknown", "min_order": "unknown", "delivery_area": "unknown"}
    key = os.getenv("OLOSTEP_API_KEY")
    if key and sup.get("website"):
        task = (
            f"For the business '{sup['name']}' (website {sup['website']}), find: what products they sell "
            f"(especially {product or 'their main products'}), their minimum order quantity, and the area they deliver to."
        )
        try:
            async with httpx.AsyncClient(timeout=45) as client:
                r = await client.post(
                    "https://api.olostep.com/v1/answers",
                    headers={"Authorization": f"Bearer {key}"},
                    json={"task": task, "json_format": {"products": "", "min_order": "", "delivery_area": ""}},
                )
                r.raise_for_status()
                content = r.json().get("result", {}).get("json_content")
                parsed = json.loads(content) if isinstance(content, str) else (content or {})
                info.update({k: v for k, v in parsed.items() if v and v != "NOT_FOUND"})
        except Exception as e:  # noqa: BLE001
            state.emit(job["id"], "error", message=f"Olostep failed for {sup['name']}: {e}")
    sup["info"] = info
    state.emit(job["id"], "supplier_enriched", supplier_id=supplier_id, info=info)
    return {"supplier_id": supplier_id, **info}


async def pick_winner(job: dict, supplier_id: str, reason: str) -> dict:
    sup = state.get_supplier(job, supplier_id)
    if not sup or not sup.get("quote"):
        return {"error": f"{supplier_id} has no quote; pick a supplier with a quote"}
    job["winner"] = {"supplier_id": supplier_id, "reason": reason}
    state.emit(job["id"], "winner", supplier_id=supplier_id, reason=reason, name=sup["name"], quote=sup["quote"])
    return {"ok": True}
