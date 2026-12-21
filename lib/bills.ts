import { plural } from "@/lib/health";
import type { BillItem } from "@/lib/types";
import { monthLabel, norm, rub, vlDay } from "@/lib/utils";

export type BillCheck = { ok: boolean; text: string };
type Line = BillItem & { plainName?: string };

const r2 = (n: number) => Math.round(n * 100) / 100;
const num = (n: number) => n.toLocaleString("ru-RU", { maximumFractionDigits: 3 });
const label = (i: Line) => `«${i.plainName ?? i.name}»`;
export const isPart = (i: { name: string }) => i.name.startsWith("в т. ч. ");
const ownLines = <T extends Line>(items: T[]) => items.filter((i) => !isPart(i));
const pct = (now: number, before: number) => Math.round(((now - before) / before) * 100);

export function billChecks(items: Line[], total: number): BillCheck[] {
  const checks: BillCheck[] = [];
  const sum = r2(ownLines(items).reduce((s, i) => s + i.amount, 0));
  const diff = r2(total - sum);
  checks.push(
    Math.abs(diff) < 1
      ? { ok: true, text: `Строки складываются в итог ${rub(total)}.` }
      : {
          ok: false,
          text: `Строки дают ${rub(sum)}, а итог — ${rub(total)}: разница ${rub(Math.abs(diff))}. Так бывает из-за перерасчёта, долга или пеней — спросите в управляющей компании, откуда она.`,
        },
  );

  const metered = items.filter((i): i is Line & { volume: number; tariff: number } => i.volume !== undefined && i.tariff !== undefined);
  const wrong = metered.filter((i) => Math.abs(i.volume * i.tariff - i.amount) > Math.max(1, i.amount * 0.01));
  for (const i of wrong) {
    checks.push({
      ok: false,
      text: `${label(i)}: ${num(i.volume)} ${i.unit ?? ""} × ${rub(i.tariff)} = ${rub(r2(i.volume * i.tariff))}, а начислено ${rub(i.amount)}. Попросите управляющую компанию объяснить разницу.`.replace("  ×", " ×"),
    });
  }
  if (metered.length && !wrong.length) {
    checks.push({ ok: true, text: `Объём × тариф сходится с начислением в ${metered.length} ${plural(metered.length, ["строке", "строках", "строках"])}.` });
  }

  const volume = (re: RegExp) => items.find((i) => re.test(norm(i.name)) && i.volume !== undefined)?.volume;
  const [sewer, hot, cold] = [volume(/водоотвед|канализ/), volume(/горяч/), volume(/холодн/)];
  if (sewer !== undefined && hot !== undefined && cold !== undefined) {
    const water = r2(hot + cold);
    checks.push(
      Math.abs(sewer - water) < 0.01
        ? { ok: true, text: `Водоотведение (${num(sewer)} м³) равно горячей и холодной воде вместе.` }
        : { ok: false, text: `Водоотведение — ${num(sewer)} м³, а горячей и холодной воды вместе ${num(water)} м³. Обычно они совпадают: уточните в управляющей компании.` },
    );
  }

  const seen = new Set<string>();
  for (const i of ownLines(items)) {
    const key = `${norm(i.name)}|${i.amount}`;
    if (seen.has(key)) checks.push({ ok: false, text: `${label(i)} встречается дважды с одной суммой — проверьте, не начислили ли её два раза.` });
    seen.add(key);
  }
  return checks;
}

export function lineDeltas<T extends Line>(items: T[], before: BillItem[] = []) {
  return items.map((i) => {
    const prev = before.find((b) => norm(b.name) === norm(i.name))?.amount;
    return { ...i, before: prev, delta: prev ? pct(i.amount, prev) : undefined };
  });
}

export function billInsights(items: Line[], total: number, history: { period: string; total: number }[], period?: string): string[] {
  const out: string[] = [];
  const top = [...ownLines(items)].sort((a, b) => b.amount - a.amount)[0];
  if (top && total > 0) out.push(`Больше всего уходит на ${label(top)}: ${rub(top.amount)}, ${Math.round((top.amount / total) * 100)} % суммы.`);
  const earlier = history.filter((h) => period && h.period < period);
  const prev = earlier.at(-1);
  if (prev && prev.total > 0) {
    const d = r2(total - prev.total);
    out.push(
      Math.abs(d) < 0.01
        ? `Столько же, сколько за ${monthLabel(prev.period).toLowerCase()}.`
        : `К прошлому месяцу (${monthLabel(prev.period).toLowerCase()}): ${d > 0 ? "+" : "−"}${rub(Math.abs(d))} (${d > 0 ? "+" : "−"}${Math.abs(pct(total, prev.total))} %).`,
    );
  }
  if (earlier.length >= 2) {
    const avg = r2(earlier.reduce((s, h) => s + h.total, 0) / earlier.length);
    const d = pct(total, avg);
    out.push(
      `В среднем за ${earlier.length} ${plural(earlier.length, ["прошлый месяц", "прошлых месяца", "прошлых месяцев"])} — ${rub(avg)}` +
        (d === 0 ? ", этот месяц на уровне среднего." : `, этот месяц на ${Math.abs(d)} % ${d > 0 ? "дороже" : "дешевле"}.`),
    );
  }
  return out;
}

const ym = (day: string) => day.slice(0, 7);
const addMonths = (period: string, n: number) => {
  const m = Number(period.slice(0, 4)) * 12 + Number(period.slice(5, 7)) - 1 + n;
  return `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}`;
};
const dayOf = (period: string, d: number) => `${period}-${String(d).padStart(2, "0")}`;
const DAY_MS = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);

export function meterReminder<K extends string>(meterDay: number, kinds: readonly K[], readings: { kind: K; date: string }[], now: number | Date) {
  const today = vlDay(now);
  const month = ym(today);
  const day = Number(today.slice(8, 10));
  const missing = kinds.filter((k) => !readings.some((r) => r.kind === k && ym(vlDay(r.date)) === month));
  if (day >= meterDay && day <= meterDay + 5 && missing.length) return { due: missing };
  return { next: dayOf(day < meterDay ? month : addMonths(month, 1), meterDay) };
}

const byPeriod = (bills: { period?: string; total: number }[]) => {
  const out = new Map<string, number>();
  for (const b of bills) if (b.period) out.set(b.period, (out.get(b.period) ?? 0) + b.total);
  return out;
};

export function winterForecast(bills: { period?: string; total: number }[], now: number | Date) {
  const today = ym(vlDay(now));
  const month = Number(today.slice(5, 7));
  const start = `${Number(today.slice(0, 4)) - (month <= 2 ? 1 : 0)}-12`;
  const totals = byPeriod(bills);
  const last = [-12, -11, -10].map((n) => totals.get(addMonths(start, n))).filter((t) => t !== undefined);
  if (!last.length) return null;
  const pairs = [...totals.keys()]
    .filter((p) => p <= today && p > addMonths(today, -12) && totals.has(addMonths(p, -12)))
    .sort()
    .slice(-3);
  const ratio = pairs.length ? pairs.reduce((s, p) => s + totals.get(p)!, 0) / pairs.reduce((s, p) => s + totals.get(addMonths(p, -12))!, 0) : null;
  const lastWinter = last.reduce((s, t) => s + t, 0) / last.length;
  return { perMonth: r2(lastWinter * (ratio ?? 1)), lastWinter: r2(lastWinter), months: last.length, ratio, pairs: pairs.length };
}

const IN_MONTH = ["январе", "феврале", "марте", "апреле", "мае", "июне", "июле", "августе", "сентябре", "октябре", "ноябре", "декабре"];
const OFF: [RegExp, string][] = [
  [/отоплен|тепл/, "тепло"],
  [/вод|канализ/, "воду"],
  [/электр|свет/, "свет"],
];

export function outageNotes(
  period: string,
  works: { kind: string; title: string; startDate: string; endDate: string | null; affectsBuilding: boolean }[],
) {
  const from = dayOf(addMonths(period, -1), 1);
  const to = vlDay(Date.parse(dayOf(addMonths(period, 1), 1)) - DAY_MS);
  return works.flatMap((w) => {
    if (w.kind !== "utility_outage" || !w.affectsBuilding) return [];
    const start = vlDay(w.startDate);
    const end = w.endDate ? vlDay(w.endDate) : start;
    if (start > to || end < from || end < start) return [];
    const what = OFF.find(([re]) => re.test(norm(w.title)))?.[1] ?? "коммунальные услуги";
    const days = daysBetween(start, end) + 1;
    const length = w.endDate ? ` на ${days} ${plural(days, ["день", "дня", "дней"])}` : "";
    return [`В ${IN_MONTH[Number(start.slice(5, 7)) - 1]} у дома отключали ${what}${length} — проверьте, есть ли перерасчёт в квитанции.`];
  });
}
