"""Demonstrate tamper evidence: change a stored receipt directly in the database, then ask /verify.

Expected result: the status changes from "ok" to "broken chain". Run scripts/demo.py first.
Usage: python scripts/tamper_demo.py <transaction_id>
"""

import json
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from sqlalchemy import update  # noqa: E402

from app.db import EventRow, SessionLocal  # noqa: E402

API = "http://127.0.0.1:8000"
tx = sys.argv[1]


def status() -> str:
    with urllib.request.urlopen(f"{API}/api/verify/{tx}", timeout=10) as r:
        return json.loads(r.read())["status"]


print("before:", status())
with SessionLocal() as s:
    s.execute(
        update(EventRow)
        .where(EventRow.transaction_id == tx, EventRow.type == "ReceiptIssued")
        .values(payload={"offer": "1.00", "gross_value": "1.00", "total_deductions": "0.00", "net_weight_g": "0.001", "fine_weight_g": "0.001", "rules_version": "v1", "offer_event_hash": "", "consent_statement_version": "consent-v1"})
    )
    s.commit()
print("after tampering:", status())
