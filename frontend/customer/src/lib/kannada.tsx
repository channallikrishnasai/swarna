import { useState } from "react";
import { knSentence, speakKannada } from "./i18n";

export function KannadaPanel({ sentences }: { sentences: string[] }) {
  const [spoken, setSpoken] = useState<boolean | null>(null);
  const text = sentences.join(" ");
  return (
    <section className="rounded-xl border border-stone-800 bg-stone-900 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-stone-200">ಕನ್ನಡ ವಿವರಣೆ</h2>
        <button
          type="button"
          className="rounded-lg border border-stone-600 px-2 py-1 text-xs text-stone-200"
          onClick={() => setSpoken(speakKannada(text))}
        >
          ▶ Play · placeholder voice
        </button>
      </div>
      <p lang="kn" className="text-sm leading-relaxed text-stone-200">
        {sentences.map((s, i) => (
          <span key={i} className="block">
            {s}
          </span>
        ))}
      </p>
      {spoken === false && <p className="mt-2 text-xs text-stone-500">Speech is not available in this browser.</p>}
    </section>
  );
}

export { knSentence };
