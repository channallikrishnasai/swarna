"""Tamper-evident event log: SHA-256 hash chain + Ed25519 signatures.

Hash = SHA-256 over canonical JSON (sorted keys, no whitespace) of
{transaction_id, sequence, timestamp, previous_hash, type, payload}.
Signature = Ed25519 over the hex hash string.
Money and weights are strings in payloads; floats are refused.
"""

from __future__ import annotations

import base64
import hashlib
import json
from typing import Any

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey

GENESIS_HASH = "0" * 64


def assert_no_floats(obj: Any) -> None:
    if isinstance(obj, float):
        raise TypeError("floats are not allowed in event payloads; use decimal strings")
    if isinstance(obj, dict):
        for v in obj.values():
            assert_no_floats(v)
    elif isinstance(obj, (list, tuple)):
        for v in obj:
            assert_no_floats(v)


def canonical_json(obj: Any) -> str:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def compute_hash(
    transaction_id: str,
    sequence: int,
    timestamp: str,
    previous_hash: str,
    event_type: str,
    payload: dict,
) -> str:
    body = {
        "transaction_id": transaction_id,
        "sequence": sequence,
        "timestamp": timestamp,
        "previous_hash": previous_hash,
        "type": event_type,
        "payload": payload,
    }
    return hashlib.sha256(canonical_json(body).encode("utf-8")).hexdigest()


def sign_hash(private_key: Ed25519PrivateKey, hash_hex: str) -> str:
    return base64.b64encode(private_key.sign(hash_hex.encode("ascii"))).decode("ascii")


def public_key_b64(public_key: Ed25519PublicKey) -> str:
    from cryptography.hazmat.primitives import serialization

    raw = public_key.public_bytes(encoding=serialization.Encoding.Raw, format=serialization.PublicFormat.Raw)
    return base64.b64encode(raw).decode("ascii")


def verify_events(events: list[dict], public_key: Ed25519PublicKey) -> dict:
    """Recompute every hash, check every link and every signature.

    `events` must be ordered by sequence and shaped like the stored rows:
    transaction_id, sequence, timestamp, previous_hash, hash, type, payload, signature.
    """
    report: dict[str, Any] = {
        "status": "ok",
        "events_checked": len(events),
        "chain_ok": True,
        "signature_ok": True,
        "first_failure": None,
        "last_hash": GENESIS_HASH if not events else events[-1]["hash"],
    }
    if not events:
        report["status"] = "empty"
        return report

    prev = GENESIS_HASH
    for index, ev in enumerate(events, start=1):
        seq = ev["sequence"]
        if seq != index:
            return _fail(report, "broken chain", f"sequence gap: expected {index}, found {seq}", chain=False)
        recomputed = compute_hash(
            ev["transaction_id"], seq, ev["timestamp"], ev["previous_hash"], ev["type"], ev["payload"]
        )
        if recomputed != ev["hash"]:
            return _fail(report, "broken chain", f"event {seq}: content does not match its hash", chain=False)
        if ev["previous_hash"] != prev:
            return _fail(report, "broken chain", f"event {seq}: previous_hash does not link to event {seq - 1}", chain=False)
        prev = ev["hash"]

    for ev in events:
        try:
            public_key.verify(base64.b64decode(ev["signature"]), ev["hash"].encode("ascii"))
        except (InvalidSignature, ValueError):
            return _fail(report, "invalid signature", f"event {ev['sequence']}: signature does not verify", sig=False)
    return report


def _fail(report: dict, status: str, detail: str, chain: bool | None = None, sig: bool | None = None) -> dict:
    report["status"] = status
    report["first_failure"] = detail
    if chain is not None:
        report["chain_ok"] = chain
    if sig is not None:
        report["signature_ok"] = sig
    return report
