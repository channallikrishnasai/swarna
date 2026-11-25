"""Transaction routes. Every write appends an event; nothing is ever updated or deleted."""

from __future__ import annotations

import asyncio
import uuid
from decimal import Decimal, InvalidOperation

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import EventRow, SessionLocal, get_session
from .engine.valuation import EnteredDeduction, PostedCharge, ValuationInputs, value
from .projection import CONSENT_STATEMENT_VERSION, build_inputs, project
from .store import append_event, event_dicts, transaction_exists, utc_now_iso

router = APIRouter(prefix="/api")


class Hub:
    """In-process fan-out to WebSocket subscribers. Writes come from threadpool workers."""

    def __init__(self) -> None:
        self.subs: dict[str, set[WebSocket]] = {}
        self.loop: asyncio.AbstractEventLoop | None = None

    def publish(self, transaction_id: str, message: dict) -> None:
        if self.loop is None:
            return
        for ws in list(self.subs.get(transaction_id, ())):
            asyncio.run_coroutine_threadsafe(ws.send_json(message), self.loop)


hub = Hub()


def _get_key():
    from .main import signing_key  # late import avoids a cycle

    return signing_key()


def _require(db: Session, tx: str) -> dict:
    if not transaction_exists(db, tx):
        raise HTTPException(404, "unknown transaction")
    return project(event_dicts(db, tx))


def _dec(name: str, raw: str, *, minimum: Decimal | None = None, maximum: Decimal | None = None) -> Decimal:
    try:
        d = Decimal(raw)
    except (InvalidOperation, TypeError):
        raise HTTPException(422, f"{name} must be a decimal string")
    if not d.is_finite():
        raise HTTPException(422, f"{name} must be finite")
    if minimum is not None and d < minimum:
        raise HTTPException(422, f"{name} must be at least {minimum}")
    if maximum is not None and d > maximum:
        raise HTTPException(422, f"{name} must be at most {maximum}")
    return d


def _append(db: Session, tx: str, event_type: str, payload: dict) -> EventRow:
    row = append_event(db, _get_key(), tx, event_type, payload)
    hub.publish(tx, {"kind": "event", "event": {"type": event_type, "sequence": row.sequence}, "state": project(event_dicts(db, tx))})
    return row


def _status_guard(state: dict, allowed: set[str], action: str) -> None:
    if state["status"] not in allowed:
        raise HTTPException(409, f"cannot {action} while status is '{state['status']}'")


class CreateBody(BaseModel):
    reference: str = Field(min_length=1, max_length=80)


class MeasurementBody(BaseModel):
    gross_weight_g: str
    non_gold_weight_g: str
    fineness: str
    reference_rate_per_g_fine: str


class ChargeBody(BaseModel):
    code: str = Field(min_length=1, max_length=32)
    amount: str
    rule: str = Field(min_length=1, max_length=64)


class DeductionBody(BaseModel):
    code: str = Field(min_length=1, max_length=32)
    amount: str


class ReviewBody(BaseModel):
    note: str = Field(default="", max_length=500)


class ConsentBody(BaseModel):
    granted: bool


@router.post("/transactions", status_code=201)
def create_transaction(body: CreateBody, db: Session = Depends(get_session)) -> dict:
    tx = "tx-" + uuid.uuid4().hex[:12]
    _append(db, tx, "TransactionOpened", {"reference": body.reference, "demo": True})
    return {"id": tx}


@router.get("/transactions")
def list_transactions(db: Session = Depends(get_session)) -> list[dict]:
    ids = list(db.scalars(select(EventRow.transaction_id).where(EventRow.sequence == 1).order_by(EventRow.id.desc())))
    out = []
    for tx in ids:
        st = project(event_dicts(db, tx))
        out.append({"id": tx, "reference": st["reference"], "status": st["status"], "created_at": st["created_at"]})
    return out


@router.get("/transactions/{tx}")
def get_transaction(tx: str, db: Session = Depends(get_session)) -> dict:
    return _require(db, tx)


@router.post("/transactions/{tx}/measurements")
def record_measurement(tx: str, body: MeasurementBody, db: Session = Depends(get_session)) -> dict:
    state = _require(db, tx)
    _status_guard(state, {"opened", "measuring"}, "record measurements")
    if state["offer_presented"] is not None:
        raise HTTPException(409, "offer already presented")
    payload = {
        "gross_weight_g": str(_dec("gross_weight_g", body.gross_weight_g, minimum=Decimal(0))),
        "non_gold_weight_g": str(_dec("non_gold_weight_g", body.non_gold_weight_g, minimum=Decimal(0))),
        "fineness": str(_dec("fineness", body.fineness, minimum=Decimal("0.000001"), maximum=Decimal(1))),
        "reference_rate_per_g_fine": str(_dec("reference_rate_per_g_fine", body.reference_rate_per_g_fine, minimum=Decimal(0))),
        "sources": {
            "gross_weight_g": "scale reading",
            "non_gold_weight_g": "entered by hand",
            "fineness": "hallmark information (not independently tested)",
            "reference_rate_per_g_fine": "illustrative rate",
        },
    }
    proposed = {**state, "measurement": payload}
    inputs = build_inputs(proposed)
    try:
        value(inputs)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    _append(db, tx, "MeasurementRecorded", payload)
    return _require(db, tx)


@router.post("/transactions/{tx}/charges")
def post_charge(tx: str, body: ChargeBody, db: Session = Depends(get_session)) -> dict:
    state = _require(db, tx)
    _status_guard(state, {"opened", "measuring"}, "post charges")
    amount = str(_dec("amount", body.amount, minimum=Decimal(0)))
    _append(db, tx, "ChargePosted", {"code": body.code, "amount": amount, "rule": body.rule})
    return _require(db, tx)


@router.post("/transactions/{tx}/deductions")
def enter_deduction(tx: str, body: DeductionBody, db: Session = Depends(get_session)) -> dict:
    state = _require(db, tx)
    _status_guard(state, {"measuring"}, "enter deductions")
    amount = str(_dec("amount", body.amount, minimum=Decimal(0)))
    proposed = {**state, "deductions": state["deductions"] + [{"code": body.code, "amount": amount, "entered_at": "", "sequence": 0}]}
    try:
        value(build_inputs(proposed))
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    _append(db, tx, "DeductionEntered", {"code": body.code, "amount": amount})
    return _require(db, tx)


@router.post("/transactions/{tx}/offer")
def present_offer(tx: str, db: Session = Depends(get_session)) -> dict:
    state = _require(db, tx)
    _status_guard(state, {"measuring"}, "present an offer")
    if state["valuation"] is None:
        raise HTTPException(422, state["valuation_error"] or "record measurements first")
    v = state["valuation"]
    _append(
        db,
        tx,
        "OfferPresented",
        {
            "offer": v["offer"],
            "gross_value": v["gross_value"],
            "total_deductions": v["total_deductions"],
            "net_weight_g": v["net_weight_g"],
            "fine_weight_g": v["fine_weight_g"],
            "rules_version": v["rules_version"],
            "flag_count": str(len(v["flags"])),
        },
    )
    return _require(db, tx)


@router.post("/transactions/{tx}/review-request")
def request_review(tx: str, body: ReviewBody, db: Session = Depends(get_session)) -> dict:
    state = _require(db, tx)
    _status_guard(state, {"offer_presented"}, "request a review")
    _append(db, tx, "ReviewRequested", {"note": body.note})
    return _require(db, tx)


@router.post("/transactions/{tx}/accept-offer")
def accept_offer(tx: str, db: Session = Depends(get_session)) -> dict:
    state = _require(db, tx)
    _status_guard(state, {"offer_presented"}, "accept the offer")
    _append(db, tx, "OfferAccepted", {"offer_event_hash": state["offer_presented"]["event_hash"]})
    return _require(db, tx)


@router.post("/transactions/{tx}/consent")
def record_consent(tx: str, body: ConsentBody, db: Session = Depends(get_session)) -> dict:
    state = _require(db, tx)
    _status_guard(state, {"offer_accepted"}, "record consent")
    ev_type = "ConsentGranted" if body.granted else "ConsentDeclined"
    _append(db, tx, ev_type, {"statement_version": CONSENT_STATEMENT_VERSION, "offer_event_hash": state["offer_presented"]["event_hash"]})
    return _require(db, tx)


@router.post("/transactions/{tx}/receipt")
def issue_receipt(tx: str, db: Session = Depends(get_session)) -> dict:
    state = _require(db, tx)
    _status_guard(state, {"consent_granted"}, "issue a receipt")
    v = state["valuation"]
    _append(
        db,
        tx,
        "ReceiptIssued",
        {
            "offer": v["offer"],
            "gross_value": v["gross_value"],
            "total_deductions": v["total_deductions"],
            "net_weight_g": v["net_weight_g"],
            "fine_weight_g": v["fine_weight_g"],
            "rules_version": v["rules_version"],
            "offer_event_hash": state["offer_presented"]["event_hash"],
            "consent_statement_version": CONSENT_STATEMENT_VERSION,
        },
    )
    return _require(db, tx)


@router.websocket("/ws/transactions/{tx}")
async def transaction_socket(websocket: WebSocket, tx: str) -> None:
    await websocket.accept()
    hub.loop = asyncio.get_running_loop()
    with SessionLocal() as db:
        if not transaction_exists(db, tx):
            await websocket.close(code=4404)
            return
        snapshot = project(event_dicts(db, tx))
    await websocket.send_json({"kind": "snapshot", "state": snapshot})
    hub.subs.setdefault(tx, set()).add(websocket)
    try:
        while True:
            await websocket.receive_text()  # keep-alive; clients send nothing meaningful
    except WebSocketDisconnect:
        pass
    finally:
        hub.subs.get(tx, set()).discard(websocket)
