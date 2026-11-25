# SWARNA — Build Status

SWARNA is a transparent old-gold exchange prototype for the Tech4Bharat GAVS 2026 finale (deadline 13 Dec 2026).

Every money figure is computed by a deterministic Decimal-only valuation engine. No AI model touches any figure.
Every displayed value shows its source. Simulated data is labelled **DEMO**. Sample rates are labelled **illustrative rate**.

## Plan (confirmed before coding)

Build order, one commit per step, each step runnable:

1. Valuation engine (Decimal, versioned rules) with pytest edge cases
2. Event log: SHA-256 hash chain, Ed25519 signatures, `GET /api/verify/{id}`
3. Partner Console: create transaction, enter values, post charges, submit deductions
4. Live Mirror: WebSocket push to the customer app, lines animated with source labels
5. Deduction Review: flag deductions above posted charge; customer can request review
6. Customer consent (separate from accepting the offer), then signed receipt
7. Passport: QR to receipt, live Verify Transaction screen
8. 3D layer behind a flag (scale + gold piece)
9. Kannada explanation with placeholder voice
10. Playwright P0 test, seeded demo script, `make demo`

Out of scope for this session (per brief): Scale Witness, document AI, Gold Replay video.

## Implemented

- (nothing yet — see git log for the commit trail)

## Simulated (labelled)

- (none yet)

## Planned

- All steps 1–10 above.
