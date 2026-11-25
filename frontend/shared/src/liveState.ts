// UI state for the Live Mirror. Every server message carries the full projection, so state is replaced, never patched.
import type { Line, Projection } from "./api";

export type LiveMessage = { kind: "snapshot" | "event"; state: Projection; event?: { type: string; sequence: number } };

export function applyMessage(_prev: Projection | null, msg: LiveMessage): Projection {
  return msg.state;
}

/** Keys of lines that were not on screen before. Drives the line-by-line entrance animation. */
export function newLineKeys(prev: Line[] | null, next: Line[]): string[] {
  const seen = new Set((prev ?? []).map((l) => l.key));
  return next.filter((l) => !seen.has(l.key)).map((l) => l.key);
}

/** Only the offer and the evidence stay on screen; declined consent never hides them. */
export function evidenceVisible(state: Projection): boolean {
  return state.offer_presented !== null || state.measurement !== null;
}
