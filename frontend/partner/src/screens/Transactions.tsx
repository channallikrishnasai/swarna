import { useEffect, useState } from "react";
import { api } from "@shared/api";
import { Btn, Card } from "../lib/ui";

interface Row { id: string; reference: string | null; status: string; created_at: string | null }

export function Transactions() {
  const [rows, setRows] = useState<Row[]>([]);
  const [ref, setRef] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const load = () => api<Row[]>("GET", "/api/transactions").then(setRows).catch((e: Error) => setErr(e.message));
  useEffect(() => { load(); }, []);

  const create = async () => {
    try {
      const r = await api<{ id: string }>("POST", "/api/transactions", { reference: ref || "Walk-in sale" });
      window.location.hash = `#/tx/${r.id}`;
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_2fr]">
      <Card title="New transaction">
        <label className="block text-sm text-stone-700">
          Reference
          <input className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="e.g. Ring set, 22K" />
        </label>
        <div className="mt-3"><Btn onClick={create}>Create transaction</Btn></div>
        {err && <p className="mt-2 text-sm text-rose-700">{err}</p>}
      </Card>
      <Card title="Transactions">
        {rows.length === 0 && <p className="text-sm text-stone-500">No transactions yet.</p>}
        <ul className="divide-y divide-stone-200">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center justify-between py-2 text-sm">
              <a className="font-mono text-stone-800 underline" href={`#/tx/${r.id}`}>{r.id}</a>
              <span className="text-stone-600">{r.reference ?? "—"}</span>
              <span className="rounded bg-stone-200 px-2 py-0.5 text-xs">{r.status}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
