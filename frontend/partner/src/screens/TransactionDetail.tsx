import { useCallback, useEffect, useState } from "react";
import { api, type Projection } from "@shared/api";
import { Btn, Card, Demo, Field, Source } from "../lib/ui";

const CUSTOMER_BASE = (import.meta.env.VITE_CUSTOMER_BASE as string | undefined) ?? "http://127.0.0.1:5173";

export function TransactionDetail({ id }: { id: string }) {
  const [s, setS] = useState<Projection | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [m, setM] = useState({ gross: "", nongold: "0", fineness: "", rate: "" });
  const [charge, setCharge] = useState({ code: "ASSAY", amount: "", rule: "CHG-ASSAY-V1" });
  const [ded, setDed] = useState({ code: "ASSAY", amount: "" });

  const load = useCallback(() => api<Projection>("GET", `/api/transactions/${encodeURIComponent(id)}`).then(setS).catch((e: Error) => setErr(e.message)), [id]);
  useEffect(() => {
    load();
    const t = window.setInterval(load, 2500);
    return () => window.clearInterval(t);
  }, [load]);

  const run = async (path: string, body?: unknown) => {
    try {
      setErr(null);
      setS(await api<Projection>("POST", `/api/transactions/${encodeURIComponent(id)}${path}`, body));
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    }
  };

  if (!s) return <p className="text-sm text-stone-600">{err ?? "Loading…"}</p>;
  const v = s.valuation;
  const measured = s.measurement !== null;
  const editable = s.status === "opened" || s.status === "measuring";
  const flagged = new Set(s.flags.map((f) => f.code));
  const customerUrl = `${CUSTOMER_BASE}/#/t/${id}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-sm text-stone-600">{id}</p>
          <h1 className="text-2xl font-bold">{s.reference ?? "Transaction"} <span className="ml-2 rounded bg-stone-200 px-2 py-0.5 align-middle text-sm font-normal">{s.status}</span></h1>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Demo />
          <a className="rounded-lg border border-stone-400 px-3 py-2" href={customerUrl} target="_blank" rel="noreferrer">Open customer Passport ↗</a>
        </div>
      </div>
      {err && <p className="rounded-lg bg-rose-100 p-3 text-sm text-rose-800" role="alert">{err}</p>}

      <div className="grid gap-6 md:grid-cols-2">
        <Card title="1 · Measurements">
          <div className="space-y-3">
            <Field label="Gross weight (g)" value={m.gross} onChange={(x) => setM({ ...m, gross: x })} source="scale reading" placeholder="10.000" />
            <Field label="Non-gold weight (g)" value={m.nongold} onChange={(x) => setM({ ...m, nongold: x })} source="entered by hand" />
            <Field label="Fineness (0–1)" value={m.fineness} onChange={(x) => setM({ ...m, fineness: x })} source="hallmark information (not independently tested)" placeholder="0.916" />
            <Field label="Reference rate (₹ per g fine)" value={m.rate} onChange={(x) => setM({ ...m, rate: x })} source="illustrative rate" placeholder="7000.00" />
            <Btn disabled={!editable} onClick={() => run("/measurements", { gross_weight_g: m.gross, non_gold_weight_g: m.nongold, fineness: m.fineness, reference_rate_per_g_fine: m.rate })}>
              {measured ? "Update measurements" : "Record measurements"}
            </Btn>
          </div>
        </Card>

        <Card title="2 · Posted charges">
          <p className="mb-2 text-xs text-stone-600">Post charges before any deduction is entered. Deductions are checked against these.</p>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Code" value={charge.code} onChange={(x) => setCharge({ ...charge, code: x })} source="posted charge" />
            <Field label="Amount ₹" value={charge.amount} onChange={(x) => setCharge({ ...charge, amount: x })} source="posted charge" />
            <Field label="Rule" value={charge.rule} onChange={(x) => setCharge({ ...charge, rule: x })} source="posted charge" />
          </div>
          <div className="mt-3"><Btn disabled={!editable} onClick={() => run("/charges", charge)}>Post charge</Btn></div>
          <ul className="mt-3 space-y-1 text-sm">
            {s.charges.map((c) => (
              <li key={c.sequence} className="flex justify-between font-mono"><span>{c.code} · {c.rule}</span><span>₹{c.amount} <span className="text-xs text-stone-500">{c.posted_at}</span></span></li>
            ))}
          </ul>
        </Card>

        <Card title="3 · Deductions">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Code" value={ded.code} onChange={(x) => setDed({ ...ded, code: x })} source="entered by hand" />
            <Field label="Amount ₹" value={ded.amount} onChange={(x) => setDed({ ...ded, amount: x })} source="entered by hand" />
          </div>
          <div className="mt-3"><Btn disabled={!measured || !editable} onClick={() => run("/deductions", ded)}>Submit deduction</Btn></div>
          <ul className="mt-3 space-y-1 text-sm">
            {s.deductions.map((d) => (
              <li key={d.sequence} className={`flex justify-between font-mono ${flagged.has(d.code) ? "text-rose-700" : ""}`}>
                <span>{d.code}</span><span>₹{d.amount}{flagged.has(d.code) && " ⚑ above posted charge"}</span>
              </li>
            ))}
          </ul>
          {s.flags.map((f) => (
            <div key={f.code + f.entered_amount} className="mt-2 rounded-lg border border-rose-400 bg-rose-50 p-2 text-xs text-rose-900">
              Flag: {f.code} entered ₹{f.entered_amount} vs posted ₹{f.posted_amount ?? "none"} at {f.posted_at ?? "—"} (rule {f.rule ?? "—"}). Excess ₹{f.excess}.
            </div>
          ))}
        </Card>

        <Card title="4 · Valuation">
          {!v && <p className="text-sm text-stone-600">{s.valuation_error ?? "Record measurements to see the valuation."}</p>}
          {v && (
            <dl className="space-y-2 text-sm">
              <Line k="Net weight" val={`${v.net_weight_g} g`} src="scale reading" />
              <Line k="Fine gold" val={`${v.fine_weight_g} g`} src="hallmark information (not independently tested)" />
              <Line k="Value of fine gold" val={`₹${v.gross_value}`} src="illustrative rate" />
              <Line k="Total deductions" val={`₹${v.total_deductions}`} src="entered by hand" />
              <div className="flex justify-between border-t pt-2 text-base font-bold"><dt>Offer</dt><dd className="font-mono">₹{v.offer}</dd></div>
            </dl>
          )}
          <div className="mt-4">
            <Btn disabled={!measured || s.status !== "measuring" || s.valuation_error !== null} onClick={() => run("/offer")}>Present offer to customer</Btn>
          </div>
          {s.offer_presented && <p className="mt-2 text-xs text-stone-600">Offer presented at {s.offer_presented.at}. Inputs are now locked.</p>}
          {s.review_requests.length > 0 && (
            <div className="mt-3 rounded-lg bg-amber-100 p-2 text-sm">Customer requested a review ({s.review_requests.length}) {s.review_requests.at(-1)?.note && `— “${s.review_requests.at(-1)?.note}”`}</div>
          )}
        </Card>
      </div>

      <Card title="Event log (live)">
        <ol className="grid gap-1 font-mono text-xs md:grid-cols-2">
          {s.events.map((e) => (
            <li key={e.sequence}>#{e.sequence} {e.type} <span className="text-stone-500">{e.timestamp}</span> <span className="text-stone-400">{e.hash.slice(0, 12)}…</span></li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-stone-600">Every event is hashed and signed. Verify: <a className="underline" href={`${import.meta.env.VITE_API_BASE ?? "http://127.0.0.1:8000"}/api/verify/${id}`} target="_blank" rel="noreferrer">/api/verify/{id}</a> · <Source s="tamper-evident log" /></p>
      </Card>
    </div>
  );
}

function Line({ k, val, src }: { k: string; val: string; src: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-stone-700">{k} <Source s={src} /></dt>
      <dd className="font-mono">{val}</dd>
    </div>
  );
}
