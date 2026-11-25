import { useState } from "react";
import type { Projection } from "@shared/api";
import { Button, Shell, SourceTag } from "../components";
import { knSentence } from "../lib/i18n";
import { KannadaPanel } from "../lib/kannada";

export function Review({ state, act, go }: { state: Projection; act: (p: string, b?: unknown) => Promise<Projection | null>; go: (s: string) => void }) {
  const [note, setNote] = useState("");
  const [requested, setRequested] = useState(false);
  const v = state.valuation;
  const o = state.offer_presented;
  if (!v || !o) return <Shell title="Deduction Review"><p>No offer yet.</p></Shell>;

  const flagged = new Set(v.flags.map((f) => f.code));
  const ok = state.status === "offer_presented";

  return (
    <Shell title="Deduction Review" back={<button className="text-sm text-amber-300" onClick={() => go("")}>← Mirror</button>}>
      <section className="rounded-xl border border-stone-800 bg-stone-900 p-3 text-sm">
        <Row label="Net weight" value={`${v.net_weight_g} g`} source="scale reading" />
        <Row label="Fine gold" value={`${v.fine_weight_g} g`} source="hallmark information (not independently tested)" />
        <Row label="Value of fine gold" value={`₹${v.gross_value}`} source="illustrative rate" />
        <Row label="Total deductions" value={`₹${v.total_deductions}`} source="entered by hand" />
        <div className="mt-2 flex items-center justify-between border-t border-stone-700 pt-2 text-base font-semibold text-amber-200">
          <span>Offer</span>
          <span className="font-mono">₹{v.offer}</span>
        </div>
      </section>

      {v.flags.length > 0 && (
        <section className="space-y-2" aria-label="flagged deductions">
          <h2 className="text-sm font-semibold text-rose-300">{v.flags.length} deduction(s) above posted charge</h2>
          {v.flags.map((f) => (
            <div key={f.code} className="rounded-xl border border-rose-500/60 bg-rose-950/30 p-3 text-sm">
              <div className="flex justify-between"><span>{f.code}</span><span className="font-mono">₹{f.entered_amount}</span></div>
              <div className="mt-1 text-stone-300">Posted charge: <span className="font-mono">₹{f.posted_amount ?? "none"}</span> <SourceTag source="posted charge" /></div>
              <div className="text-xs text-stone-400">Posted at {f.posted_at ?? "—"} · rule {f.rule ?? "—"} · excess ₹{f.excess}</div>
            </div>
          ))}
        </section>
      )}
      {flagged.size === 0 && <p className="text-sm text-emerald-300">No deduction is above its posted charge.</p>}

      <section className="space-y-2">
        <label className="block text-sm text-stone-300" htmlFor="note">Question about a deduction (optional)</label>
        <textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} className="w-full rounded-xl border border-stone-700 bg-stone-900 p-2 text-sm" />
        <Button
          tone="ghost"
          disabled={!ok || requested}
          onClick={async () => {
            const r = await act("/review-request", { note });
            if (r) setRequested(true);
          }}
        >
          {requested || state.review_requests.length > 0 ? "Review requested" : "Request a review"}
        </Button>
      </section>

      <KannadaPanel sentences={[knSentence("explain_offer", { gross_value: v.gross_value, total_deductions: v.total_deductions, offer: v.offer })]} />

      <p className="text-xs text-stone-400">Accepting the offer does not give consent for a receipt. You will be asked separately.</p>
      <Button disabled={!ok} onClick={async () => { const r = await act("/accept-offer"); if (r) go("consent"); }}>
        Accept the offer
      </Button>
    </Shell>
  );
}

function Row({ label, value, source }: { label: string; value: string; source: string }) {
  return (
    <div className="flex flex-col gap-0.5 py-1">
      <div className="flex justify-between"><span className="text-stone-300">{label}</span><span className="font-mono">{value}</span></div>
      <SourceTag source={source} />
    </div>
  );
}
