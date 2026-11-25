"""Seed one DEMO transaction through the public API and check that it verifies.

Runs the whole P0 flow with no database edits. Exits non-zero if verification fails.
Usage: python scripts/demo.py [api_base]
"""

from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8")
API = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000"
CUSTOMER = "http://127.0.0.1:5173"
PARTNER = "http://127.0.0.1:5174"


def call(method: str, path: str, body: dict | None = None) -> dict:
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(API + path, data=data, method=method, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        raise SystemExit(f"{method} {path} failed: {e.code} {e.read().decode()}")


def main() -> None:
    started = time.monotonic()
    tx = call("POST", "/api/transactions", {"reference": "DEMO · 22K ring set"})["id"]
    call("POST", f"/api/transactions/{tx}/measurements", {
        "gross_weight_g": "10.000", "non_gold_weight_g": "0.500",
        "fineness": "0.916", "reference_rate_per_g_fine": "7000.00",
    })
    call("POST", f"/api/transactions/{tx}/charges", {"code": "ASSAY", "amount": "150.00", "rule": "CHG-ASSAY-V1"})
    call("POST", f"/api/transactions/{tx}/deductions", {"code": "ASSAY", "amount": "200.00"})  # above posted: flagged
    call("POST", f"/api/transactions/{tx}/offer")
    call("POST", f"/api/transactions/{tx}/review-request", {"note": "Why is assay above the posted charge?"})
    call("POST", f"/api/transactions/{tx}/accept-offer")
    call("POST", f"/api/transactions/{tx}/consent", {"granted": True})
    receipt = call("POST", f"/api/transactions/{tx}/receipt")
    report = call("GET", f"/api/verify/{tx}")
    elapsed = time.monotonic() - started

    print(f"Transaction   {tx}  (DEMO, illustrative rate)")
    print(f"Offer         ₹{receipt['receipt']['offer']}")
    print(f"Customer      {CUSTOMER}/#/t/{tx}")
    print(f"Receipt       {CUSTOMER}/#/t/{tx}/receipt")
    print(f"Partner       {PARTNER}/#/tx/{tx}")
    print(f"Verify        {API}/api/verify/{tx}  ->  {report['status']}")
    print(f"Done in {elapsed:.1f}s")
    if report["status"] != "ok":
        raise SystemExit("verification failed")


if __name__ == "__main__":
    main()
