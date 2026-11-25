import type { ReactNode } from "react";

/** Every displayed value carries its source. Keep the wording exactly as the brief specifies. */
export function SourceTag({ source }: { source: string }) {
  const hallmark = source.startsWith("hallmark");
  const tone = hallmark
    ? "border-amber-600/60 text-amber-300"
    : source === "illustrative rate"
      ? "border-fuchsia-500/60 text-fuchsia-300"
      : source === "posted charge"
        ? "border-sky-500/60 text-sky-300"
        : source === "scale reading"
          ? "border-emerald-500/60 text-emerald-300"
          : "border-stone-500 text-stone-300";
  return (
    <span className={`inline-block rounded border px-1.5 py-0.5 text-[11px] leading-none ${tone}`}>{source}</span>
  );
}

export function DemoBanner() {
  return (
    <div className="bg-amber-400 px-3 py-1 text-center text-xs font-semibold tracking-wide text-stone-950">
      DEMO · simulated data · illustrative rate
    </div>
  );
}

export function Shell({ title, children, back }: { title: string; children: ReactNode; back?: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-stone-950 text-stone-100">
      <DemoBanner />
      <header className="flex items-center justify-between gap-2 border-b border-stone-800 px-4 py-3">
        <h1 className="text-lg font-semibold text-amber-300">{title}</h1>
        {back}
      </header>
      <main className="flex-1 space-y-4 px-4 py-4">{children}</main>
      <footer className="px-4 pb-4 text-center text-[11px] text-stone-500">
        SWARNA · tamper-evident ledger · prototype
      </footer>
    </div>
  );
}

export function Button({
  children,
  onClick,
  disabled,
  tone = "primary",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: "primary" | "ghost" | "danger";
}) {
  const base = "w-full rounded-xl px-4 py-3 text-base font-semibold transition disabled:opacity-40";
  const styles = {
    primary: "bg-amber-400 text-stone-950 active:scale-[0.99]",
    ghost: "border border-stone-600 text-stone-200",
    danger: "border border-rose-500 text-rose-300",
  } as const;
  return (
    <button type="button" className={`${base} ${styles[tone]}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}
