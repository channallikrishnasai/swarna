import { AnimatePresence, motion } from "framer-motion";
import { lazy, Suspense } from "react";
import type { Projection } from "@shared/api";
import { Button, Shell, SourceTag } from "../components";
import { KannadaPanel } from "../lib/kannada";
import { knSentence } from "../lib/i18n";
import { threeDEnabled } from "../lib/flags";

const Scene3D = lazy(() => import("../three/Scene3D"));

export function Mirror({ state, connected, go }: { state: Projection; connected: boolean; go: (s: string) => void }) {
  const v = state.valuation;
  const m = state.measurement as Record<string, string> | null;
  const offerReady = state.offer_presented !== null;
  const netG = v ? Number(v.net_weight_g) : 0;
  const grossG = m ? Number(m.gross_weight_g) : 0;
  const offerRatio = v && Number(v.gross_value) > 0 ? Number(v.offer) / Number(v.gross_value) : 0;

  return (
    <Shell title="Live Mirror" back={<span className={`text-xs ${connected ? "text-emerald-400" : "text-rose-400"}`}>{connected ? "● live" : "● reconnecting"}</span>}>
      <p className="text-sm text-stone-300">{state.reference ?? "Transaction"} · {state.transaction_id}</p>
      <p className="text-sm text-stone-400">{knSentence("mirror_intro", {})}</p>

      <ol className="space-y-2" aria-live="polite">
        <AnimatePresence initial={false}>
          {state.lines.map((l) => (
            <motion.li
              key={l.key}
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className="rounded-xl border border-stone-800 bg-stone-900 px-3 py-2"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm text-stone-300">{l.label}</span>
                <span className="font-mono text-base text-amber-200">{l.value}</span>
              </div>
              <div className="mt-1">
                <SourceTag source={l.source} />
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
      {state.lines.length === 0 && <p className="text-sm text-stone-500">Waiting for the partner to enter the first reading…</p>}

      {threeDEnabled() && v && (
        <Suspense fallback={<p className="text-xs text-stone-500">Loading 3D view…</p>}>
          <Scene3D grossWeightG={grossG} netWeightG={netG} offerRatio={offerRatio} />
        </Suspense>
      )}

      {v && m && (
        <KannadaPanel
          sentences={[
            knSentence("explain_weights", {
              gross_weight_g: m.gross_weight_g,
              non_gold_weight_g: m.non_gold_weight_g,
              net_weight_g: v.net_weight_g,
            }),
            knSentence("explain_fineness", { fineness_percent: (Number(m.fineness) * 100).toFixed(1) }),
          ]}
        />
      )}

      {offerReady ? (
        <Button onClick={() => go("review")}>Review the offer</Button>
      ) : (
        <p className="rounded-xl border border-dashed border-stone-700 p-3 text-center text-sm text-stone-400">
          The offer appears here once the partner presents it.
        </p>
      )}
    </Shell>
  );
}
