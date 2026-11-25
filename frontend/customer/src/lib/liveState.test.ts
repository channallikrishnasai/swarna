import { describe, expect, it } from "vitest";
import { applyMessage, evidenceVisible, newLineKeys } from "@shared/liveState";
import type { Line, Projection } from "@shared/api";

const base = (over: Partial<Projection> = {}): Projection =>
  ({
    transaction_id: "tx-1",
    status: "opened",
    demo: true,
    reference: null,
    created_at: null,
    measurement: null,
    charges: [],
    deductions: [],
    review_requests: [],
    valuation: null,
    valuation_error: null,
    flags: [],
    offer_presented: null,
    offer_accepted: null,
    consent: null,
    receipt: null,
    lines: [],
    events: [],
    ...over,
  }) as Projection;

const line = (key: string): Line => ({ key, label: key, value: "1", source: "entered by hand", at: "t", sequence: 1 });

describe("live state", () => {
  it("replaces state from the latest message", () => {
    const next = base({ status: "measuring" });
    expect(applyMessage(base(), { kind: "event", state: next })).toBe(next);
  });

  it("reports only newly added lines so each animates in once", () => {
    expect(newLineKeys(null, [line("a"), line("b")])).toEqual(["a", "b"]);
    expect(newLineKeys([line("a")], [line("a"), line("b")])).toEqual(["b"]);
    expect(newLineKeys([line("a")], [line("a")])).toEqual([]);
  });

  it("keeps evidence visible after consent is declined", () => {
    const declined = base({
      status: "consent_declined",
      measurement: { gross_weight_g: "1" },
      offer_presented: { offer: "1", at: "t", sequence: 3, event_hash: "h" } as unknown as Projection["offer_presented"],
    });
    expect(evidenceVisible(declined)).toBe(true);
    expect(evidenceVisible(base())).toBe(false);
  });
});
