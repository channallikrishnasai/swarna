# SWARNA — Build Status

SWARNA is a transparent old-gold exchange prototype for the Tech4Bharat GAVS 2026 finale (deadline 13 Dec 2026).

Every money figure comes from a deterministic, Decimal-only valuation engine. No AI model touches any figure.
Every displayed value shows its source. Simulated data is labelled **DEMO**. Sample rates are labelled **illustrative rate**.

Last milestone update: P0 flow complete end to end (steps 1–10 of the brief). Verified on PostgreSQL 16 (docker compose) and on SQLite. Verified by 32 pytest, 3 Vitest and 3 Playwright tests (see below).

## Implemented

- **Valuation engine** (`backend/app/engine/valuation.py`): Decimal only, versioned rule set `v1`, half-even rounding, deduction flags against posted charges (exact match is not flagged; above is flagged with posted value, posting timestamp and rule; no posted charge is flagged). Rejects impossible inputs (non-gold above gross, fineness outside (0, 1], deductions above value, floats).
- **Event log** (`backend/app/eventlog.py`, `store.py`, `db.py`): each event has transaction_id, sequence, timestamp, previous_hash, hash, type, payload, signature. Hash = SHA-256 over canonical JSON (sorted keys, no whitespace). Signature = Ed25519 over the hash. Payloads refuse floats. The store has append and read only; no update or delete code path exists.
- **Verify** (`GET /api/verify/{id}`): recomputes every hash, checks every link, verifies every signature. Returns `ok`, `broken chain` or `invalid signature`. Verify rows (chain integrity, signature, consent, timestamp, measurement source) are computed from stored events on each request.
- **Signing key**: `backend/.env` (git-ignored), created by `backend/scripts/gen_key.py`. Public key at `GET /api/public-key`.
- **Transaction API** (`backend/app/api.py`): create, measurements, charges, deductions, present offer, review request, accept offer, consent (separate step), receipt. State is a projection of the event log. Inputs lock once the offer is presented. Declined consent keeps the offer and evidence visible and issues no receipt.
- **Live push**: WebSocket `/api/ws/transactions/{id}` sends a snapshot, then the full projection after each event.
- **Partner Console** (`frontend/partner`): create transaction, enter values with source labels, post charges, submit deductions (flags shown inline), present offer, live event list, link to the customer Passport.
- **Customer Passport** (`frontend/customer`, mobile-first):
  - Live Mirror: each line animates in with its source label.
  - Deduction Review: flagged rows show posted value, posted timestamp and rule; customer can request a review.
  - Consent: separate screen after accepting the offer.
  - Signed receipt with QR code to the receipt URL.
  - Verify Transaction screen: transaction ID, chain integrity, signature, consent, timestamp and measurement source, refreshed every 4 s.
- **3D layer** (`frontend/customer/src/three/Scene3D.tsx`): digital scale plate and rotating gold piece, sized and paced by ledger values. Lazy-loaded behind `?3d=1` or `VITE_ENABLE_3D=1`; `?3d=0` turns it off. Procedural geometry only, so no texture or model files. Targets: dpr capped at 1.5, `powerPreference: low-power`.
- **Kannada**: fixed templates in `i18n/kn.json`, filled with ledger numbers only. Playback uses the browser speech API, labelled "placeholder voice".
- **Copy rules**: the UI says "tamper-evident", never "immutable" or "tamper-proof" (checked by grep).
- **Demo scripts**: `scripts/demo.ps1` (starts the database if Docker is running, otherwise SQLite; starts the API and both frontends; seeds one DEMO transaction via the API only). `scripts/demo.py`. `scripts/tamper_demo.py` changes a stored receipt directly in the database, then shows `ok` → `broken chain`.
- **Tests**:
  - pytest: 32 passing (engine edge cases, hash chain, tamper cases, endpoint, full API flow)
  - Vitest: 3 passing (live state reducer, line-animation keys, evidence visibility after decline)
  - Playwright: 3 passing on Chromium. One runs the full P0 flow across partner and customer contexts. One checks that 3D appears with `?3d=1` and is absent with `?3d=0`. One declines consent and checks that no receipt is issued and the offer stays reachable.

## Simulated (labelled)

- **DEMO** on every seeded and newly created transaction; a DEMO banner shows on both apps.
- **Reference rate** ₹7000.00 per gram of fine gold is an **illustrative rate**, not a market price.
- **Hallmark fineness and non-gold weight** in the seed are typed values, shown as "hallmark information (not independently tested)" and "entered by hand". No scale hardware is connected.
- **Placeholder voice**: browser speech synthesis, labelled as such.
- **Kannada text** was drafted for this prototype. It needs review by a native speaker before any public use.
- **Access control**: none. The transaction ID in the URL is the only key. This is a prototype.

## Planned / not done

- **pytest runs on SQLite only.** The Postgres path was checked with the demo and Playwright, not with pytest.
- **Human rehearsal not done.** Timings are from the scripted flow (seed script about 1.0 s over five runs; Playwright P0 test about 2.8 s), not from a person clicking through with a second phone.
- **Python version.** The brief asks for 3.12. The build machine has 3.14. Dependencies are unpinned ranges and were tested only on 3.14.
- **`make`** is not installed on the build machine. The `Makefile` wraps `scripts/demo.ps1`, which is the path that was run.
- **Append-only enforcement is at the application layer only.** A database trigger or a row-level revoke would add a second layer.
- **Single rule set** (`v1`). No migration tooling; tables are created with `create_all`.
- **3D performance** is not measured on a low-cost Android phone. The customer JS bundle grows by about 880 KB raw (about 240 KB gzip) when the 3D chunk loads. That is code, not assets.
- **Playwright** runs on Chromium only.
- **Out of scope for this session** (per brief): Scale Witness, document AI, Gold Replay video.
