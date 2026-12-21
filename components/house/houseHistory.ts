import { monthLabel, vlDay } from "@/lib/utils";

export interface HistoryMonth {
  period: string;
  short: string;
  label: string;
  issues: number;
  works: number;
}

export function houseHistory(
  issues: { createdAt: string }[],
  works: { startDate: string }[],
  now: Date,
  months = 6,
): HistoryMonth[] | null {
  const [y, m] = vlDay(now).split("-").map(Number);
  const periods = Array.from({ length: months }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (months - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
  const count = (dates: string[], period: string) => dates.filter((t) => vlDay(t).startsWith(period)).length;
  const issueDates = issues.map((i) => i.createdAt);
  const workDates = works.map((w) => w.startDate);
  const out = periods.map((period) => ({
    period,
    short: new Date(`${period}-15`).toLocaleDateString("ru-RU", { month: "short" }).replace(".", ""),
    label: monthLabel(period),
    issues: count(issueDates, period),
    works: count(workDates, period),
  }));
  return out.some((h) => h.issues || h.works) ? out : null;
}
