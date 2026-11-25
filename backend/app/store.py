"""Append-only writes to the event log. There is no update or delete here, by design."""

from __future__ import annotations

from datetime import datetime, timezone

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .db import EventRow, events_for
from .eventlog import GENESIS_HASH, assert_no_floats, compute_hash, sign_hash


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def append_event(
    db: Session,
    private_key: Ed25519PrivateKey,
    transaction_id: str,
    event_type: str,
    payload: dict,
    timestamp: str | None = None,
) -> EventRow:
    assert_no_floats(payload)
    last = db.scalar(
        select(EventRow).where(EventRow.transaction_id == transaction_id).order_by(EventRow.sequence.desc()).limit(1)
    )
    sequence = 1 if last is None else last.sequence + 1
    previous_hash = GENESIS_HASH if last is None else last.hash
    ts = timestamp or utc_now_iso()
    h = compute_hash(transaction_id, sequence, ts, previous_hash, event_type, payload)
    row = EventRow(
        transaction_id=transaction_id,
        sequence=sequence,
        timestamp=ts,
        type=event_type,
        previous_hash=previous_hash,
        hash=h,
        payload=payload,
        signature=sign_hash(private_key, h),
    )
    db.add(row)
    db.commit()
    return row


def event_dicts(db: Session, transaction_id: str) -> list[dict]:
    return [
        {
            "transaction_id": e.transaction_id,
            "sequence": e.sequence,
            "timestamp": e.timestamp,
            "type": e.type,
            "previous_hash": e.previous_hash,
            "hash": e.hash,
            "payload": e.payload,
            "signature": e.signature,
        }
        for e in events_for(db, transaction_id)
    ]


def transaction_exists(db: Session, transaction_id: str) -> bool:
    return bool(db.scalar(select(func.count()).select_from(EventRow).where(EventRow.transaction_id == transaction_id)))
