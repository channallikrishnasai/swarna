import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update
from sqlalchemy.orm import sessionmaker

from app import main
from app.db import EventRow, get_session, init_db, make_engine
from app.keys import generate_seed_b64
from app.store import append_event
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

import base64


@pytest.fixture()
def client(tmp_path, monkeypatch):
    seed = generate_seed_b64()
    monkeypatch.setenv("SWARNA_SIGNING_SEED", seed)
    monkeypatch.setattr(main, "signing_key", main.signing_key.__wrapped__)  # drop cache
    eng = make_engine(f"sqlite:///{tmp_path / 'api.db'}")
    init_db(eng)
    session_factory = sessionmaker(bind=eng)
    key = Ed25519PrivateKey.from_private_bytes(base64.b64decode(seed))
    with session_factory() as s:
        for i in range(2):
            append_event(s, key, "tx-api-1", "Demo", {"n": i, "amount": "5.00"})

    def override():
        s = session_factory()
        try:
            yield s
        finally:
            s.close()

    main.app.dependency_overrides[get_session] = override
    with TestClient(main.app) as c:
        c.session_factory = session_factory
        yield c
    main.app.dependency_overrides.clear()


def test_verify_ok(client):
    r = client.get("/api/verify/tx-api-1")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_tampered_stored_receipt_reports_broken_chain(client):
    with client.session_factory() as s:
        s.execute(
            update(EventRow)
            .where(EventRow.transaction_id == "tx-api-1", EventRow.sequence == 1)
            .values(payload={"n": 0, "amount": "500000.00"})
        )
        s.commit()
    assert client.get("/api/verify/tx-api-1").json()["status"] == "broken chain"


def test_unknown_transaction_is_404(client):
    assert client.get("/api/verify/nope").status_code == 404
