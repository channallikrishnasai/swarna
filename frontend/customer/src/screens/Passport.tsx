import { QRCodeSVG } from "qrcode.react";
import type { Projection } from "@shared/api";
import { Button, Shell, SourceTag } from "../components";
import { KannadaPanel } from "../lib/kannada";
import { knSentence } from "../lib/i18n";

export function Passport({ state, go }: { state: Projection; go: (s: string) => void }) {
  const r = state.receipt;
  const receiptUrl = `${window.location.origin}${window.location.pathname}#/t/${state.transaction_id}/receipt`;
  if (!r) {
    return (
      <Shell title="Passport" back={<button className="text-sm text-amber-300" onClick={() => go("")}>← Mirror</button>}>
        <p className="rounded-xl border border-dashed border-stone-700 p-3 text-sm text-stone-400">No signed receipt yet. A receipt appears after you accept the offer and consent.</p>
      </Shell>
    );
  }
  return (
    <Shell title="Passport">
      <section className="rounded-2xl border border-amber-500/50 bg-gradient-to-b from-stone-900 to-stone-950 p-4">
        <p className="text-xs uppercase tracking-widest text-amber-400">Signed receipt</p>
        <p className="mt-1 font-mono text-xs break-all text-stone-400">{state.transaction_id}</p>
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <span className="text-stone-400">Net weight <SourceTag source="scale reading" /></span><span className="text-right font-mono">{r.net_weight_g} g</span>
          <span className="text-stone-400">Offer <SourceTag source="calculated from the sources above" /></span><span className="text-right font-mono text-amber-200">₹{r.offer}</span>
          <span className="text-stone-400">Issued</span><span className="text-right text-xs">{r.at}</span>
        </div>
        <div className="mt-4 flex justify-center rounded-xl bg-white p-3">
          <QRCodeSVG value={receiptUrl} size={176} />
        </div>
        <p className="mt-2 text-center text-[11px] text-stone-500">Scan to open this receipt</p>
      </section>
      <KannadaPanel sentences={[knSentence("explain_receipt", {})]} />
      <Button onClick={() => go("verify")}>Verify this transaction</Button>
    </Shell>
  );
}
