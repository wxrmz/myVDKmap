import { z } from "zod";
import { BILL_KINDS } from "@/lib/types";

export const MIN_NEIGHBOURS = 3;

export const SharedBillRow = z.object({
  buildingId: z.string().min(1).max(200),
  kind: z.enum(BILL_KINDS),
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Период — в виде ГГГГ-ММ"),
  total: z.number().positive().max(1_000_000),
});
export const SharedBillsBody = z.object({ bills: z.array(SharedBillRow).max(500) });
type Row = z.infer<typeof SharedBillRow>;

export function shareRows(bills: { buildingId?: string; kind?: Row["kind"]; period?: string; total: number; savedAt: string }[]): Row[] {
  const out = new Map<string, Row>();
  for (const b of [...bills].sort((x, y) => x.savedAt.localeCompare(y.savedAt))) {
    if (!b.buildingId || !b.period || b.total <= 0) continue;
    const row = { buildingId: b.buildingId, kind: b.kind ?? "housing", period: b.period, total: b.total };
    out.set(`${row.buildingId}|${row.kind}|${row.period}`, row);
  }
  return [...out.values()];
}

export function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const KEY = "vdk-share-bills";
export const readShareOptIn = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};
export function writeShareOptIn(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
  }
}
