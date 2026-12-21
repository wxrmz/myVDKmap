import type { BuildingPassportDTO } from "@/lib/types";
import { rub } from "@/lib/utils";

interface CompareRow {
  label: string;
  a: string;
  b: string;
  better: "a" | "b" | null;
  alert?: { a: boolean; b: boolean };
}

const NONE = "—";
const isBad = (condition: string | null) => condition !== null && condition !== "Исправный";

function winner(a: number | null, b: number | null, prefer: "more" | "less"): CompareRow["better"] {
  if (a === null || b === null || a === b) return null;
  return (prefer === "more" ? a > b : a < b) ? "a" : "b";
}

export function compareRows(x: BuildingPassportDTO, y: BuildingPassportDTO): CompareRow[] {
  const row = <T,>(label: string, get: (p: BuildingPassportDTO) => T, show: (v: T) => string, better?: (a: T, b: T) => CompareRow["better"]) => {
    const [a, b] = [get(x), get(y)];
    return { label, a: show(a), b: show(b), better: better ? better(a, b) : null };
  };
  const num = (v: number | null) => (v === null ? NONE : v.toLocaleString("ru-RU"));
  const lastBill = (p: BuildingPassportDTO) => p.bills.at(-1)?.total ?? null;
  return [
    row("Здоровье дома", (p) => p.health, (h) => `${h.score} · ${h.label}`, (a, b) => winner(a.score, b.score, "more")),
    {
      ...row("Состояние", (p) => p.building.condition, (c) => (c ? c.toLocaleLowerCase("ru") : NONE)),
      alert: { a: isBad(x.building.condition), b: isBad(y.building.condition) },
    },
    row("Управляющая компания", (p) => p.building.managementCompany?.name ?? null, (n) => n ?? "не выбрана"),
    row("Открытые проблемы", (p) => p.openIssues.length, num, (a, b) => winner(a, b, "less")),
    row("Решено проблем", (p) => p.resolvedIssues.length, num),
    row("Работы рядом", (p) => p.works.length, num),
    row("Площадь, м²", (p) => p.building.areaM2, num),
    row("Этажей", (p) => p.building.floors, num),
    row("Год постройки", (p) => p.building.yearBuilt, (v) => (v === null ? NONE : String(v))),
    row("Последняя квитанция", lastBill, (v) => (v === null ? NONE : rub(v))),
  ];
}
