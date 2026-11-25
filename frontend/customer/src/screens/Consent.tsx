import type { Projection } from "@shared/api";
import { Button, Shell } from "../components";
import { KannadaPanel } from "../lib/kannada";
import { knSentence } from "../lib/i18n";

export function Consent({ state, act, go }: { state: Projection; act: (p: string, b?: unknown) => Promise<Projection | null>; go: (s: string) => void }) {
  const v = state.valuation;
  const declined = state.status === "consent_declined";
  const granted = state.status === "consent_granted" || state.status === "receipted";

  if (declined) {
    return (
      <Shell title="Consent" back={<button className="text-sm text-amber-300" onClick={() => go("review")}>← Review</button>}>
        <p className="rounded-xl border border-stone-700 p-3 text-sm">You did not consent. No receipt has been issued.</p>
        <p className="text-sm text-stone-400">The offer and the evidence you saw stay visible.</p>
        <Button tone="ghost" onClick={() => go("review")}>Look at the offer again</Button>
      </Shell>
    );
  }

  return (
    <Shell title="Consent" back={<button className="text-sm text-amber-300" onClick={() => go("review")}>← Review</button>}>
      <section className="rounded-xl border border-stone-800 bg-stone-900 p-3 text-sm leading-relaxed">
        <p>You accepted an offer of <span className="font-mono text-amber-200">₹{v?.offer ?? "—"}</span>.</p>
        <p className="mt-2">Separately, do you consent to SWARNA issuing a signed receipt for this transaction? The receipt records the numbers above and their sources.</p>
      </section>
      <p className="text-xs text-stone-400">{knSentence("explain_consent", {})}</p>
      {granted ? (
        <Button onClick={() => go("receipt")}>View your receipt</Button>
      ) : (
        <>
          <Button
            onClick={async () => {
              // Consent, then issue the receipt. Two events: consent is recorded before any receipt exists.
              const consented = await act("/consent", { granted: true });
              if (consented && (await act("/receipt"))) go("receipt");
            }}
          >
            Yes, I consent to a signed receipt
          </Button>
          <Button tone="danger" onClick={() => act("/consent", { granted: false })}>
            No, not now
          </Button>
        </>
      )}
      <KannadaPanel sentences={[knSentence("explain_flags", { flag_count: String(state.flags.length) })]} />
    </Shell>
  );
}
