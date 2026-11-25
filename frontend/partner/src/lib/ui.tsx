import type { ReactNode } from "react";

export function Source({ s }: { s: string }) {
  return <span className="inline-block rounded border border-stone-400 px-1.5 py-0.5 text-[11px] text-stone-600">{s}</span>;
}

export function Demo() {
  return <span className="rounded bg-amber-300 px-1.5 py-0.5 text-[11px] font-bold text-stone-900">DEMO</span>;
}

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-stone-300 bg-white p-4 shadow-sm">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-600">{title}</h2>
      {children}
    </section>
  );
}

export function Field({ label, value, onChange, source, placeholder }: { label: string; value: string; onChange: (v: string) => void; source: string; placeholder?: string }) {
  return (
    <label className="block text-sm">
      <span className="flex items-center justify-between text-stone-700">
        {label} <Source s={source} />
      </span>
      <input
        className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 font-mono"
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function Btn({ children, onClick, disabled, secondary }: { children: ReactNode; onClick: () => void; disabled?: boolean; secondary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-40 ${secondary ? "border border-stone-400 text-stone-800" : "bg-stone-900 text-amber-200"}`}
    >
      {children}
    </button>
  );
}
