import { useEffect, useState } from "react";
import { Shell } from "./components";
import { Mirror } from "./screens/Mirror";
import { Review } from "./screens/Review";
import { Consent } from "./screens/Consent";
import { Passport } from "./screens/Passport";
import { Verify } from "./screens/Verify";
import { useTransaction } from "./lib/useTransaction";

/** Hash routes: #/t/<id>[/<screen>]. Screens: review, consent, receipt, verify. */
function parseHash(): { id: string | null; screen: string } {
  const m = window.location.hash.match(/^#\/t\/([^/]+)(?:\/(\w+))?/);
  return m ? { id: decodeURIComponent(m[1]), screen: m[2] ?? "" } : { id: null, screen: "" };
}

export function App() {
  const [route, setRoute] = useState(parseHash);
  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const go = (screen: string) => {
    window.location.hash = route.id ? `#/t/${route.id}${screen ? `/${screen}` : ""}` : "";
  };

  if (!route.id) {
    return (
      <Shell title="SWARNA Passport">
        <p className="text-sm text-stone-300">Open this app from the link shown in the Partner Console.</p>
      </Shell>
    );
  }
  return <TransactionView id={route.id} screen={route.screen} go={go} />;
}

function TransactionView({ id, screen, go }: { id: string; screen: string; go: (s: string) => void }) {
  const { state, connected, error, act } = useTransaction(id);
  if (!state) {
    return (
      <Shell title="SWARNA Passport">
        <p className="text-sm text-stone-400">{error ?? "Connecting to the live ledger…"}</p>
      </Shell>
    );
  }
  switch (screen) {
    case "review":
      return <Review state={state} act={act} go={go} />;
    case "consent":
      return <Consent state={state} act={act} go={go} />;
    case "receipt":
      return <Passport state={state} go={go} />;
    case "verify":
      return <Verify id={id} go={go} />;
    default:
      return <Mirror state={state} connected={connected} go={go} />;
  }
}
