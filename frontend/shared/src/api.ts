// Shared client for the SWARNA API. Money and weights arrive as decimal strings; never parse them to float for display math.

export const API_BASE: string =
  (import.meta.env.VITE_API_BASE as string | undefined) ?? "http://127.0.0.1:8000";
export const WS_BASE: string = API_BASE.replace(/^http/, "ws");

export interface Flag {
  code: string;
  entered_amount: string;
  posted_amount: string | null;
  excess: string;
  posted_at: string | null;
  rule: string | null;
  reason: string;
}

export interface Valuation {
  rules_version: string;
  net_weight_g: string;
  fine_weight_g: string;
  gross_value: string;
  total_deductions: string;
  offer: string;
  flags: Flag[];
}

export interface Line {
  key: string;
  label: string;
  value: string;
  source: string;
  at: string;
  sequence: number;
}

export interface Projection {
  transaction_id: string;
  status: string;
  demo: boolean;
  reference: string | null;
  created_at: string | null;
  measurement: Record<string, unknown> | null;
  charges: { code: string; amount: string; rule: string; posted_at: string; sequence: number }[];
  deductions: { code: string; amount: string; entered_at: string; sequence: number }[];
  review_requests: { note: string; at: string; sequence: number }[];
  valuation: Valuation | null;
  valuation_error: string | null;
  flags: Flag[];
  offer_presented: (Record<string, string> & { at: string; sequence: number; event_hash: string }) | null;
  offer_accepted: { at: string; sequence: number } | null;
  consent: { granted: boolean; at: string; sequence: number; statement_version: string } | null;
  receipt: (Record<string, string> & { at: string; sequence: number; receipt_hash: string }) | null;
  lines: Line[];
  events: { sequence: number; type: string; timestamp: string; hash: string }[];
}

export interface VerifyReport {
  transaction_id: string;
  status: string;
  events_checked: number;
  first_failure: string | null;
  last_hash: string;
  checks: {
    chain_integrity: { ok: boolean; detail: string };
    signature: { ok: boolean; detail: string };
    consent: { ok: boolean; detail: string };
    timestamp: { ok: boolean; detail: string };
    measurement_source: { ok: boolean; detail: { field: string; source: string }[] | string };
    events: Projection["events"];
  };
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const j = await res.json();
      detail = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail);
    } catch {
      /* keep statusText */
    }
    throw new ApiError(res.status, detail);
  }
  return (await res.json()) as T;
}
