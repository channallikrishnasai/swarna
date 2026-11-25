import base64

import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from sqlalchemy.orm import sessionmaker

from app.db import EventRow, init_db, make_engine
from app.eventlog import GENESIS_HASH, assert_no_floats, verify_events
from app.store import append_event, event_dicts

TX = "tx-test-001"


@pytest.fixture()
def key():
    return Ed25519PrivateKey.generate()


@pytest.fixture()
def db(tmp_path):
    eng = make_engine(f"sqlite:///{tmp_path / 'log.db'}")
    init_db(eng)
    session = sessionmaker(bind=eng)()
    yield session
    session.close()


def seed(db, key, n=3):
    for i in range(n):
        append_event(db, key, TX, "Test", {"i": i, "amount": "10.00"}, timestamp=f"2026-12-01T10:0{i}:00Z")
    return event_dicts(db, TX)


def test_links_and_signatures_verify(db, key):
    rows = seed(db, key)
    assert rows[0]["previous_hash"] == GENESIS_HASH
    assert rows[1]["previous_hash"] == rows[0]["hash"]
    report = verify_events(rows, key.public_key())
    assert report["status"] == "ok"
    assert report["events_checked"] == 3


def test_changed_payload_is_a_broken_chain(db, key):
    rows = seed(db, key)
    rows[1]["payload"] = {"i": 1, "amount": "99999.00"}
    assert verify_events(rows, key.public_key())["status"] == "broken chain"


def test_recomputed_hash_without_resigning_is_an_invalid_signature(db, key):
    from app.eventlog import compute_hash

    rows = seed(db, key)
    rows[1]["payload"] = {"i": 1, "amount": "99999.00"}
    rows[1]["hash"] = compute_hash(TX, 2, rows[1]["timestamp"], rows[1]["previous_hash"], "Test", rows[1]["payload"])
    rows[2]["previous_hash"] = rows[1]["hash"]
    rows[2]["hash"] = compute_hash(TX, 3, rows[2]["timestamp"], rows[2]["previous_hash"], "Test", rows[2]["payload"])
    report = verify_events(rows, key.public_key())
    assert report["status"] == "invalid signature"


def test_deleted_middle_event_breaks_the_chain(db, key):
    rows = seed(db, key)
    del rows[1]
    assert verify_events(rows, key.public_key())["status"] == "broken chain"


def test_signature_from_another_key_is_rejected(db, key):
    rows = seed(db, key)
    other = Ed25519PrivateKey.generate()
    assert verify_events(rows, other.public_key())["status"] == "invalid signature"


def test_floats_are_refused_in_payloads(db, key):
    with pytest.raises(TypeError):
        append_event(db, key, TX, "Bad", {"amount": 1.5})
    with pytest.raises(TypeError):
        assert_no_floats({"nested": [{"x": 0.1}]})


def test_no_update_path_exists_in_the_store():
    # Guard against adding mutation helpers to the append-only store.
    import app.store as store

    names = [n for n in dir(store) if not n.startswith("_")]
    assert not any(n.startswith(("update", "delete", "remove", "edit")) for n in names)


def test_signature_is_base64_ed25519(db, key):
    rows = seed(db, key, n=1)
    assert len(base64.b64decode(rows[0]["signature"])) == 64
