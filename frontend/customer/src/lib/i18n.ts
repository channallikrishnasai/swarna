import kn from "@i18n/kn.json";

type Vars = Record<string, string | number>;

/** Fills a fixed Kannada template with ledger numbers. No generated text, no model. */
export function knSentence(key: keyof Omit<typeof kn, "_note">, vars: Vars): string {
  return (kn[key] as string).replace(/\{(\w+)\}/g, (_, k: string) => {
    if (!(k in vars)) throw new Error(`missing template value: ${k}`);
    return String(vars[k]);
  });
}

/** Placeholder voice: browser speech synthesis. The UI labels it as a placeholder. */
export function speakKannada(text: string): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "kn-IN";
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
  return true;
}
