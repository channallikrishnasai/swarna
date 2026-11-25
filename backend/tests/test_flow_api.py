"""End-to-end API flow against a temporary SQLite database (no Postgres needed for tests)."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update
from sqlalchemy.orm import sessionmaker

from app import main
from app.db import EventRow, get_session, init_db, make_engine
from app.keys import generate_seed_b64


@pytest.fixture()
def api(tmp_path, monkeypatch):
    monkeypatch.setenv("SWARNA_SIGNING_SEED", generate_seed_b64())
    monkeypatch.setattr(main, "signing_key", main.signing_key.__wrapped__)
    eng = make_engine(f"sqlite:///{tmp_path / 'flow.db'}")
    init_db(eng)
    factory = sessionmaker(bind=eng)

    def override():
        s = factory()
        try:
            yield s
        finally:
            s.close()

    main.app.dependency_overrides[get_session] = override
    with TestClient(main.app) as c:
        c.factory = factory
        yield c
    main.app.dependency_overrides.clear()


def _measured_tx(c):
    tx = c.post("/api/transactions", json={"reference": "Ring set"}).json()["id"]
    r = c.post(
        f"/api/transactions/{tx}/measurements",
        json={"gross_weight_g": "10.000", "non_gold_weight_g": "0.500", "fineness": "0.916", "reference_rate_per_g_fine": "7000.00"},
    )
    assert r.status_code == 200, r.text
    return tx


def test_full_happy_path_produces_verified_receipt(api):
    c = api
    tx = _measured_tx(c)
    c.post(f"/api/transactions/{tx}/charges", json={"code": "ASSAY", "amount": "150.00", "rule": "CHG-ASSAY-V1"})
    r = c.post(f"/api/transactions/{tx}/deductions", json={"code": "ASSAY", "amount": "150.00"})
    assert r.json()["flags"] == []
    offer = c.post(f"/api/transactions/{tx}/offer").json()
    assert offer["status"] == "offer_presented"
    # net 9.500 g * 0.916 = 8.702 g fine; * 7000 = 60914.00; less 150.00 assay = 60764.00
    assert offer["valuation"]["offer"] == "60764.00"
    assert c.post(f"/api/transactions/{tx}/accept-offer").json()["status"] == "offer_accepted"
    assert c.post(f"/api/transactions/{tx}/consent", json={"granted": True}).json()["status"] == "consent_granted"
    rec = c.post(f"/api/transactions/{tx}/receipt").json()
    assert rec["status"] == "receipted"
    v = c.get(f"/api/verify/{tx}").json()
    assert v["status"] == "ok"
    assert v["checks"]["consent"]["ok"] is True
    assert v["checks"]["timestamp"]["ok"] is True


def test_deduction_above_posted_charge_is_flagged(api):
    c = api
    tx = _measured_tx(c)
    c.post(f"/api/transactions/{tx}/charges", json={"code": "ASSAY", "amount": "150.00", "rule": "CHG-ASSAY-V1"})
    r = c.post(f"/api/transactions/{tx}/deductions", json={"code": "ASSAY", "amount": "200.00"}).json()
    assert len(r["flags"]) == 1
    assert r["flags"][0]["posted_amount"] == "150.00"
    assert r["flags"][0]["excess"] == "50.00"


def test_declined_consent_keeps_evidence_and_issues_no_receipt(api):
    c = api
    tx = _measured_tx(c)
    c.post(f"/api/transactions/{tx}/offer")
    c.post(f"/api/transactions/{tx}/accept-offer")
    st = c.post(f"/api/transactions/{tx}/consent", json={"granted": False}).json()
    assert st["status"] == "consent_declined"
    assert st["valuation"] is not None  # evidence stays visible
    assert st["offer_presented"] is not None
    assert c.post(f"/api/transactions/{tx}/receipt").status_code == 409


def test_consent_requires_accepted_offer(api):
    c = api
    tx = _measured_tx(c)
    assert c.post(f"/api/transactions/{tx}/consent", json={"granted": True}).status_code == 409


def test_no_inputs_after_offer_is_presented(api):
    c = api
    tx = _measured_tx(c)
    c.post(f"/api/transactions/{tx}/offer")
    assert c.post(f"/api/transactions/{tx}/deductions", json={"code": "X", "amount": "1"}).status_code == 409


def test_bad_decimal_input_is_rejected(api):
    c = api
    tx = c.post("/api/transactions", json={"reference": "x"}).json()["id"]
    r = c.post(
        f"/api/transactions/{tx}/measurements",
        json={"gross_weight_g": "ten", "non_gold_weight_g": "0", "fineness": "0.9", "reference_rate_per_g_fine": "1"},
    )
    assert r.status_code == 422


def test_tampering_with_receipt_breaks_verification(api):
    c = api
    tx = _measured_tx(c)
    c.post(f"/api/transactions/{tx}/offer")
    c.post(f"/api/transactions/{tx}/accept-offer")
    c.post(f"/api/transactions/{tx}/consent", json={"granted": True})
    c.post(f"/api/transactions/{tx}/receipt")
    with c.factory() as s:
        s.execute(
            update(EventRow)
            .where(EventRow.transaction_id == tx, EventRow.type == "ReceiptIssued")
            .values(payload={"offer": "999999.00", "fine_weight_g": "1", "net_weight_g": "1", "gross_value": "1", "total_deductions": "0", "rules_version": "v1", "offer_event_hash": "x", "consent_statement_version": "consent-v1"})
        )
        s.commit()
    assert c.get(f"/api/verify/{tx}").json()["status"] == "broken chain"
