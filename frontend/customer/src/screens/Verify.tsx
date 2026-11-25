import { useEffect, useState } from "react";
import { api, type VerifyReport } from "@shared/api";
import { Button, Shell } from "../components";

type Row = { label: string; ok: boolean; detail: string };

function rowsFrom(r: VerifyReport): Row[] {
  const src = r.checks.measurement_source.detail;
  const sourceText = Array.isArray(src) ? src.map((s) => `${s.field}: ${s.source}`).join(" · ") : String(src);
  return [
    { label: "Transaction ID", ok: true, detail: r.transaction_id },
    { label: "Chain integrity", ok: r.checks.chain_integrity.ok, detail: r.checks.chain_integrity.detail },
    { label: "Signature", ok: r.checks.signature.ok, detail: r.checks.signature.detail },
    { label: "Consent", ok: r.checks.consent.ok, detail: r.checks.consent.detail },
    { label: "Timestamp", ok: r.checks.timestamp.ok, detail: r.checks.timestamp.detail },
    { label: "Measurement source", ok: Array.isArray(src) && src.length > 0, detail: sourceText },
  ];
}

export function Verify({ id, go }: { id: string; go: (s: string) => void }) {
  const [report, setReport] = useState<VerifyReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    try {
      setReport(await api<VerifyReport>("GET", `/api/verify/${encodeURIComponent(id)}`));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    run();
    const t = window.setInterval(run, 4000); // every row is recomputed from the stored events
    return () => window.clearInterval(t);
  }, [id]);

  const good = report?.status === "ok";
  return (
    <Shell title="Verify Transaction" back={<button className="text-sm text-amber-300" onClick={() => go("receipt")}>← Passport</button>}>
      {report && (
        <div className={`rounded-xl p-3 text-center text-sm font-semibold ${good ? "bg-emerald-900/60 text-emerald-200" : "bg-rose-900/70 text-rose-100"}`}>
          Status: {report.status}
        </div>
      )}
      {error && <p className="text-sm text-rose-300">{error}</p>}
      <ul className="divide-y divide-stone-800 rounded-xl border border-stone-800">
        {report && rowsFrom(report).map((row) => (
          <li key={row.label} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
            <div>
              <div className="text-stone-300">{row.label}</div>
              <div className="break-all text-xs text-stone-500">{row.detail}</div>
            </div>
            <span className={row.ok ? "text-emerald-400" : "text-rose-400"}>{row.ok ? "✓" : "✗"}</span>
          </li>
        ))}
      </ul>
      {report && (
        <p className="text-xs text-stone-500">
          {report.events_checked} events checked. Last hash <span className="font-mono">{report.last_hash.slice(0, 16)}…</span>. This ledger is tamper-evident: edits break the chain or the signature.
        </p>
      )}
      <Button tone="ghost" onClick={run}>Verify again</Button>
    </Shell>
  );
}
