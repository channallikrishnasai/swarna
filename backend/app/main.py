"""FastAPI application: event log verification (more routes are added per milestone)."""

from __future__ import annotations

from contextlib import asynccontextmanager
from functools import lru_cache

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from .db import get_session, init_db
from .eventlog import public_key_b64, verify_events
from .keys import load_private_key
from .store import event_dicts, transaction_exists


@asynccontextmanager
async def _lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="SWARNA", version="0.1.0", lifespan=_lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:5174", "http://127.0.0.1:5173", "http://127.0.0.1:5174"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@lru_cache(maxsize=1)
def signing_key():
    return load_private_key()


@app.get("/api/public-key")
def public_key() -> dict:
    return {"algorithm": "Ed25519", "public_key_b64": public_key_b64(signing_key().public_key())}


@app.get("/api/verify/{transaction_id}")
def verify(transaction_id: str, db: Session = Depends(get_session)) -> dict:
    if not transaction_exists(db, transaction_id):
        raise HTTPException(status_code=404, detail="unknown transaction")
    rows = event_dicts(db, transaction_id)
    return {"transaction_id": transaction_id, **verify_events(rows, signing_key().public_key())}
