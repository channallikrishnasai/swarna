"""Transaction state, rebuilt from the event log on every read. The log is the only source of truth."""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from .engine.valuation import EnteredDeduction, PostedCharge, ValuationInputs, value

SOURCES = {
    "gross_weight_g": "scale reading",
    "non_gold_weight_g": "entered by hand",
    "fineness": "hallmark information (not independently tested)",
    "reference_rate_per_g_fine": "illustrative rate",
    "charge": "posted charge",
    "deduction": "entered by hand",
}

STATUS_ORDER = [
    "opened",
    "measuring",
    "offer_presented",
    "offer_accepted",
    "consent_granted",
    "consent_declined",
    "receipted",
]

CONSENT_STATEMENT_VERSION = "consent-v1"


def _d(s: str | None) -> Decimal | None:
    return None if s is None else Decimal(s)


def build_inputs(state: dict) -> ValuationInputs | None:
    m = state["measurement"]
    if m is None:
        return None
    return ValuationInputs(
        gross_weight_g=Decimal(m["gross_weight_g"]),
        non_gold_weight_g=Decimal(m["non_gold_weight_g"]),
        fineness=Decimal(m["fineness"]),
        reference_rate_per_g_fine=Decimal(m["reference_rate_per_g_fine"]),
        posted_charges=tuple(
            PostedCharge(c["code"], Decimal(c["amount"]), c["posted_at"], c["rule"]) for c in state["charges"]
        ),
        deductions=tuple(EnteredDeduction(d["code"], Decimal(d["amount"]), d["entered_at"]) for d in state["deductions"]),
    )


def _valuation_view(v) -> dict[str, Any]:
    return {
        "rules_version": v.rules_version,
        "net_weight_g": str(v.net_weight_g),
        "fine_weight_g": str(v.fine_weight_g),
        "gross_value": str(v.gross_value),
        "total_deductions": str(v.total_deductions),
        "offer": str(v.offer),
        "flags": [
            {
                "code": f.code,
                "entered_amount": str(f.entered_amount),
                "posted_amount": None if f.posted_amount is None else str(f.posted_amount),
                "excess": str(f.excess),
                "posted_at": f.posted_at,
                "rule": f.rule,
                "reason": f.reason,
            }
            for f in v.flags
        ],
    }


def project(events: list[dict]) -> dict:
    """events: ordered dicts from the store (type, sequence, timestamp, hash, payload)."""
    state: dict[str, Any] = {
        "transaction_id": events[0]["transaction_id"] if events else None,
        "status": "opened",
        "demo": True,
        "reference": None,
        "created_at": None,
        "measurement": None,
        "charges": [],
        "deductions": [],
        "review_requests": [],
        "offer_presented": None,
        "offer_accepted": None,
        "consent": None,
        "receipt": None,
        "lines": [],
        "events": [],
    }
    for ev in events:
        t, p, ts = ev["type"], ev["payload"], ev["timestamp"]
        state["events"].append({"sequence": ev["sequence"], "type": t, "timestamp": ts, "hash": ev["hash"]})
        if t == "TransactionOpened":
            state["reference"] = p["reference"]
            state["created_at"] = ts
            state["demo"] = p.get("demo", True)
        elif t == "MeasurementRecorded":
            state["measurement"] = {**p, "recorded_at": ts, "sequence": ev["sequence"]}
            state["status"] = "measuring"
            state["lines"].extend(_measurement_lines(p, ts, ev["sequence"]))
        elif t == "ChargePosted":
            state["charges"].append({"code": p["code"], "amount": p["amount"], "rule": p["rule"], "posted_at": ts, "sequence": ev["sequence"]})
            state["lines"].append(_line(f"charge:{p['code']}", f"Posted charge {p['code']}", p["amount"], SOURCES["charge"], ts, ev["sequence"]))
        elif t == "DeductionEntered":
            state["deductions"].append({"code": p["code"], "amount": p["amount"], "entered_at": ts, "sequence": ev["sequence"]})
            state["lines"].append(_line(f"deduction:{len(state['deductions'])}", f"Deduction {p['code']}", p["amount"], SOURCES["deduction"], ts, ev["sequence"]))
        elif t == "OfferPresented":
            state["offer_presented"] = {**p, "at": ts, "sequence": ev["sequence"], "event_hash": ev["hash"]}
            state["status"] = "offer_presented"
            state["lines"].append(_line("offer", "Offer to customer", p["offer"], "calculated from the sources above", ts, ev["sequence"]))
        elif t == "ReviewRequested":
            state["review_requests"].append({"note": p.get("note", ""), "at": ts, "sequence": ev["sequence"]})
        elif t == "OfferAccepted":
            state["offer_accepted"] = {"at": ts, "sequence": ev["sequence"], "offer_event_hash": p["offer_event_hash"]}
            state["status"] = "offer_accepted"
        elif t == "ConsentGranted":
            state["consent"] = {"granted": True, "at": ts, "sequence": ev["sequence"], "statement_version": p["statement_version"]}
            state["status"] = "consent_granted"
        elif t == "ConsentDeclined":
            state["consent"] = {"granted": False, "at": ts, "sequence": ev["sequence"], "statement_version": p["statement_version"]}
            state["status"] = "consent_declined"
        elif t == "ReceiptIssued":
            state["receipt"] = {**p, "at": ts, "sequence": ev["sequence"], "receipt_hash": ev["hash"]}
            state["status"] = "receipted"

    state["valuation"] = None
    state["flags"] = []
    state["valuation_error"] = None
    inputs = build_inputs(state)
    if inputs is not None:
        try:
            v = value(inputs)
            state["valuation"] = _valuation_view(v)
            state["flags"] = state["valuation"]["flags"]
        except ValueError as exc:
            state["valuation_error"] = str(exc)
    return state


def _line(key: str, label: str, amount: str, source: str, at: str, seq: int) -> dict:
    return {"key": f"{key}:{seq}", "label": label, "value": amount, "source": source, "at": at, "sequence": seq}


def _measurement_lines(p: dict, ts: str, seq: int) -> list[dict]:
    return [
        {"key": f"gross:{seq}", "label": "Gross weight", "value": f"{p['gross_weight_g']} g", "source": SOURCES["gross_weight_g"], "at": ts, "sequence": seq},
        {"key": f"nongold:{seq}", "label": "Non-gold weight", "value": f"{p['non_gold_weight_g']} g", "source": SOURCES["non_gold_weight_g"], "at": ts, "sequence": seq},
        {"key": f"fineness:{seq}", "label": "Fineness", "value": str(Decimal(p["fineness"]) * 100) + " %", "source": SOURCES["fineness"], "at": ts, "sequence": seq},
        {"key": f"rate:{seq}", "label": "Reference rate (DEMO)", "value": f"{p['reference_rate_per_g_fine']} per g fine", "source": SOURCES["reference_rate_per_g_fine"], "at": ts, "sequence": seq},
    ]
