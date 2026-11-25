"""FastAPI application: transactions, live WebSocket, and event-log verification."""

from __future__ import annotations

from contextlib import asynccontextmanager
from functools import lru_cache

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from .api import hub, router
from .db import get_session, init_db
from .eventlog import public_key_b64, verify_events
from .keys import load_private_key
from .projection import project
from .store import event_dicts, transaction_exists


@asynccontextmanager
async def _lifespan(_app: FastAPI):
    import asyncio

    init_db()
    hub.loop = asyncio.get_running_loop()
    yield


app = FastAPI(title="SWARNA", version="0.2.0", lifespan=_lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:5174", "http://127.0.0.1:5173", "http://127.0.0.1:5174"],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router)


@lru_cache(maxsize=1)
def signing_key():
    return load_private_key()


@app.get("/api/public-key")
def public_key() -> dict:
    return {"algorithm": "Ed25519", "public_key_b64": public_key_b64(signing_key().public_key())}


def _live_checks(events: list[dict], report: dict) -> dict:
    """Each row is computed from the stored events at request time."""
    state = project(events)
    consent = state["consent"]
    receipt = state["receipt"]
    measurement = state["measurement"]
    sources = []
    if measurement:
        sources = [
            {"field": k, "source": v} for k, v in measurement.get("sources", {}).items()
        ]
    return {
        "chain_integrity": {"ok": report["chain_ok"], "detail": "every hash recomputes and links to the previous event"
                            if report["chain_ok"] else report["first_failure"]},
        "signature": {"ok": report["signature_ok"], "detail": "Ed25519 signature verifies with the published public key"
                      if report["signature_ok"] else report["first_failure"]},
        "consent": {
            "ok": bool(consent and consent["granted"]),
            "detail": (f"granted at {consent['at']}" if consent and consent["granted"]
                       else "declined" if consent else "not recorded yet"),
        },
        "timestamp": {"ok": receipt is not None, "detail": receipt["at"] if receipt else "no receipt issued yet"},
        "measurement_source": {"ok": bool(sources), "detail": sources},
        "events": state["events"],
    }


@app.get("/api/verify/{transaction_id}")
def verify(transaction_id: str, db: Session = Depends(get_session)) -> dict:
    if not transaction_exists(db, transaction_id):
        raise HTTPException(status_code=404, detail="unknown transaction")
    events = event_dicts(db, transaction_id)
    report = verify_events(events, signing_key().public_key())
    return {
        "transaction_id": transaction_id,
        "status": report["status"],
        "events_checked": report["events_checked"],
        "first_failure": report["first_failure"],
        "last_hash": report["last_hash"],
        "checks": _live_checks(events, report),
    }
