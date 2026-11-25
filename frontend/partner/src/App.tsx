import { useEffect, useState } from "react";
import { Demo } from "./lib/ui";
import { Transactions } from "./screens/Transactions";
import { TransactionDetail } from "./screens/TransactionDetail";

export function App() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const id = hash.match(/^#\/tx\/([^/]+)/)?.[1];
  return (
    <div className="min-h-dvh bg-stone-100 text-stone-900">
      <header className="flex items-center justify-between border-b border-stone-300 bg-white px-6 py-3">
        <a href="#/" className="text-lg font-bold text-stone-900">SWARNA <span className="font-normal text-stone-500">Partner Console</span></a>
        <div className="flex items-center gap-2 text-xs text-stone-600"><Demo /> simulated data, illustrative rate</div>
      </header>
      <div className="mx-auto max-w-5xl p-6">
        {id ? <TransactionDetail id={decodeURIComponent(id)} /> : <Transactions />}
      </div>
    </div>
  );
}
