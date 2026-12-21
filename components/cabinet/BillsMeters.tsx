"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ChevronDown, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CheckList, Insights, Share } from "@/components/flows/BillParts";
import { api } from "@/components/flows/api";
import { billChecks, billInsights, isPart, lineDeltas, meterReminder, outageNotes, winterForecast } from "@/lib/bills";
import { readShareOptIn, shareRows, writeShareOptIn } from "@/lib/billShare";
import { plural } from "@/lib/health";
import { DEFAULT_SETTINGS, METER_KINDS, updateCabinet, type Cabinet, type MeterKind } from "@/lib/cabinet";
import { BILL_KIND_LABELS, BILL_KINDS, type HouseSummaryDTO } from "@/lib/types";
import { cn, dayLabel, monthLabel, norm, rub } from "@/lib/utils";
import { CabinetSection, Empty, useHouseSummaries, useCabinet } from "./shared";

const isCapRepair = (name: string) => /капремонт|капитальн/.test(norm(name));

const noop = () => () => {};

export function BillsSection() {
  const { bills } = useCabinet();
  const [open, setOpen] = useState<string | null>(null);
  const sorted = [...bills].sort((a, b) => (b.period ?? "").localeCompare(a.period ?? ""));
  const groups = BILL_KINDS.map((k) => ({ kind: k, bills: sorted.filter((b) => (b.kind ?? "housing") === k) })).filter((g) => g.bills.length);
  const summaries = useHouseSummaries([...new Set(bills.flatMap((b) => (b.buildingId ? [b.buildingId] : [])))]);
  const [now] = useState(Date.now);
  const forecast = winterForecast(groups.find((g) => g.kind === "housing")?.bills ?? [], now);

  const stored = useSyncExternalStore(noop, readShareOptIn, () => false);
  const [choice, setChoice] = useState<boolean | null>(null);
  const share = choice ?? stored;
  const rows = JSON.stringify(shareRows(bills));
  useEffect(() => {
    if (!share) return;
    api("/api/bills/neighbors", { method: "PUT", body: { bills: JSON.parse(rows) } }).then((r) => {
      if (r) return;
      writeShareOptIn(false);
      setChoice(false);
    });
  }, [share, rows]);
  async function toggleShare(on: boolean) {
    if (!on && !(await api("/api/bills/neighbors", { method: "DELETE" }))) return;
    writeShareOptIn(on);
    setChoice(on);
  }

  const capRepair = sorted.flatMap((b) => b.items.filter((i) => isCapRepair(i.name) || isCapRepair(i.plainName)).map((i) => ({ period: b.period, amount: i.amount })));

  return (
    <>
      <CabinetSection title="Мои квитанции">
        {groups.length ? (
          groups.map((g) => (
            <div key={g.kind} className="flex flex-col">
              <h3 className="pt-1 text-sm font-medium text-muted-foreground">{BILL_KIND_LABELS[g.kind]}</h3>
              <ul className="flex flex-col divide-y divide-border">
                {g.bills.map((b, n) => (
                  <li key={b.id} className="flex flex-col">
                    <div className="flex items-center gap-3 py-2.5">
                    <button
                      type="button"
                      aria-expanded={open === b.id}
                      onClick={() => setOpen(open === b.id ? null : b.id)}
                      className="flex flex-1 items-center gap-3 text-left"
                    >
                      <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open === b.id && "rotate-180")} />
                      <span className="flex-1 font-medium">{b.period ? monthLabel(b.period) : "Без периода"}</span>
                      <span className="font-medium tabular-nums">{rub(b.total)}</span>
                    </button>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      aria-label="Удалить квитанцию"
                      onClick={() => updateCabinet((c) => ({ ...c, bills: c.bills.filter((x) => x.id !== b.id) }))}
                      className="rounded-full"
                    >
                      <Trash2 />
                    </Button>
                    </div>
                    {open === b.id && (
                      <BillDetail bill={b} earlier={g.bills.slice(n + 1)} works={summaries?.find((h) => h.id === b.buildingId)?.works ?? []} />
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))
        ) : (
          <Empty>
            Сохранённых квитанций нет.{" "}
            <Link href="/bill" prefetch className="font-medium text-foreground underline underline-offset-4">
              Разобрать квитанцию
            </Link>
          </Empty>
        )}
        {groups.length > 0 && (
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" checked={share} onChange={(e) => toggleShare(e.target.checked)} className="mt-0.5 size-4 accent-foreground" />
            <span>
              Делиться суммами анонимно
              <span className="block text-xs text-muted-foreground">Соседи видят только среднее по дому, когда поделились хотя бы трое. Нужен вход.</span>
            </span>
          </label>
        )}
      </CabinetSection>

      {groups.some((g) => g.kind === "housing") && (
        <CabinetSection title="Прогноз на зиму">
          {forecast ? (
            <>
              <p className="text-sm">
                Коммуналка зимой — около <span className="font-medium">{rub(forecast.perMonth)}</span> в месяц.
              </p>
              <p className="text-xs text-muted-foreground">
                {forecast.ratio === null
                  ? `Как прошлой зимой (${rub(forecast.lastWinter)} в среднем за ${forecast.months} мес.): квитанций за те же месяцы прошлого года нет, рост не учтён.`
                  : `Прошлая зима (${rub(forecast.lastWinter)} в среднем за ${forecast.months} мес.) × ${forecast.ratio.toLocaleString("ru-RU", { maximumFractionDigits: 2 })} — во столько последние ${forecast.pairs} мес. дороже тех же месяцев год назад.`}
              </p>
            </>
          ) : (
            <Empty>Пока мало квитанций для прогноза: нужна хотя бы одна за прошлую зиму.</Empty>
          )}
        </CabinetSection>
      )}

      {sorted.length > 0 && (
        <CabinetSection title="Взносы на капремонт">
          {capRepair.length ? (
            <>
              <p className="text-sm">
                Всего в сохранённых квитанциях: <span className="font-medium">{rub(capRepair.reduce((s, x) => s + x.amount, 0))}</span>
              </p>
              <ul className="flex flex-col gap-1 text-sm">
                {capRepair.map((x, i) => (
                  <li key={i} className="flex justify-between">
                    <span className="text-muted-foreground">{x.period ? monthLabel(x.period) : "Без периода"}</span>
                    <span className="tabular-nums">{rub(x.amount)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <Empty>В сохранённых квитанциях взносов на капремонт нет.</Empty>
          )}
        </CabinetSection>
      )}
    </>
  );
}

type SavedBill = Cabinet["bills"][number];

function useNeighbours(bill: SavedBill) {
  const [line, setLine] = useState<string | null>(null);
  const { buildingId, period, total } = bill;
  const kind = bill.kind ?? "housing";
  useEffect(() => {
    if (!buildingId || !period) return;
    const ctrl = new AbortController();
    fetch(`/api/bills/neighbors?${new URLSearchParams({ building: buildingId, kind, period })}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<{ count: number; median?: number }>) : null))
      .then((r) => {
        if (!r?.median) return;
        const d = Math.round(((total - r.median) / r.median) * 100);
        setLine(
          `У соседей по дому в среднем ${rub(r.median)} (по ${r.count} ${plural(r.count, ["квитанции", "квитанциям", "квитанциям"])})` +
            (d === 0 ? ", у вас столько же." : `, у вас на ${Math.abs(d)} % ${d > 0 ? "больше" : "меньше"}.`) +
            (d >= 30 ? " Стоит проверить объёмы и счётчики." : ""),
        );
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [buildingId, kind, period, total]);
  return line;
}

function BillDetail({ bill, earlier, works }: { bill: SavedBill; earlier: SavedBill[]; works: HouseSummaryDTO["works"] }) {
  const prev = earlier.find((b) => b.period && bill.period && b.period < bill.period);
  const history = [...earlier, bill].filter((b) => b.period).map((b) => ({ period: b.period!, total: b.total })).sort((a, b) => (a.period < b.period ? -1 : 1));
  const neighbours = useNeighbours(bill);
  const insights = [
    ...billInsights(bill.items, bill.total, history, bill.period),
    ...(neighbours ? [neighbours] : []),
    ...(bill.period ? outageNotes(bill.period, works) : []),
  ];
  const checks = billChecks(bill.items, bill.total);
  return (
    <div className="flex flex-col gap-3 pb-3 pl-7 animate-in fade-in duration-200">
      <Insights items={insights} />
      <ul className="flex flex-col divide-y divide-border">
        {lineDeltas(bill.items, prev?.items).map((i, n) => (
          <li key={n} className="flex gap-3 py-2">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-sm font-medium">{i.plainName}</span>
              {i.explanation && <span className="text-xs text-muted-foreground">{i.explanation}</span>}
              {i.plainName !== i.name && <span className="text-xs text-muted-foreground">В квитанции: {i.name}</span>}
              {!isPart(i) && bill.total > 0 && <Share part={i.amount} of={bill.total} />}
            </div>
            <span className="flex shrink-0 flex-col items-end text-sm">
              <span className="font-medium tabular-nums">{rub(i.amount)}</span>
              {i.delta !== undefined && i.delta !== 0 && (
                <span className={cn("text-xs tabular-nums", i.delta > 0 ? "text-coral" : "text-turquoise")}>
                  {i.delta > 0 ? "+" : "−"}
                  {Math.abs(i.delta)} % к прошлой
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
      <CheckList checks={checks} />
    </div>
  );
}

const METER: Record<MeterKind, { label: string; unit: string }> = {
  cold: { label: "Холодная вода", unit: "м³" },
  hot: { label: "Горячая вода", unit: "м³" },
  power: { label: "Электричество", unit: "кВт·ч" },
};
const fmt = (n: number) => n.toLocaleString("ru-RU", { maximumFractionDigits: 3 });

export function MetersSection() {
  const { meters, settings } = useCabinet();
  const [kind, setKind] = useState<MeterKind>("cold");
  const [value, setValue] = useState("");
  const history = meters.filter((m) => m.kind === kind).sort((a, b) => b.date.localeCompare(a.date));
  const meterDay = (settings ?? DEFAULT_SETTINGS).meterDay;
  const [now] = useState(Date.now);
  const reminder = meterReminder(meterDay, METER_KINDS, meters, now);

  function add(e: React.FormEvent) {
    e.preventDefault();
    const v = Number(value.replace(",", "."));
    if (!Number.isFinite(v) || v < 0) return toast.error("Введите показание числом, например 123,45");
    if (history[0] && v < history[0].value) return toast.error(`Показание меньше прошлого (${fmt(history[0].value)} ${METER[kind].unit})`);
    const entry = { id: `meter-${kind}-${Date.now()}`, kind, value: v, date: new Date().toISOString() };
    updateCabinet((c) => ({ ...c, meters: [...c.meters, entry] }));
    setValue("");
    toast.success("Показание сохранено");
  }

  return (
    <CabinetSection title="Счётчики">
      {reminder.due ? (
        <p className="rounded-xl bg-muted p-3 text-sm">
          <span className="font-medium">Пора передать показания</span>: {reminder.due.map((k) => METER[k].label.toLowerCase()).join(", ")}.
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">Следующий раз — {dayLabel(`${reminder.next}T12:00`)}</p>
      )}
      <div role="radiogroup" aria-label="Счётчик" className="flex flex-wrap gap-2">
        {METER_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => setKind(k)}
            className={cn(
              "h-9 rounded-full px-3.5 text-sm font-medium ring-1 transition-colors",
              kind === k ? "bg-foreground text-background ring-foreground" : "bg-card ring-border hover:bg-muted",
            )}
          >
            {METER[k].label}
          </button>
        ))}
      </div>
      <form onSubmit={add} className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Показание, {METER[kind].unit}</span>
          <Input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Новое показание" className="h-11 pr-14" />
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">{METER[kind].unit}</span>
        </label>
        <Button type="submit" className="h-11 rounded-xl" disabled={!value.trim()}>
          Внести
        </Button>
      </form>
      {history.length ? (
        <ul className="flex flex-col divide-y divide-border text-sm">
          {history.map((m, i) => {
            const prev = history[i + 1];
            return (
              <li key={m.id} className="flex justify-between gap-3 py-2">
                <span className="text-muted-foreground">{dayLabel(m.date)}</span>
                <span className="tabular-nums">
                  {fmt(m.value)} {METER[kind].unit}
                  {prev && <span className="text-muted-foreground"> · +{fmt(m.value - prev.value)}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>Показаний пока нет.</Empty>
      )}
    </CabinetSection>
  );
}
