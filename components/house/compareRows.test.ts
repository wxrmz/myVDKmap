import assert from "node:assert/strict";
import type { BuildingPassportDTO } from "@/lib/types";
import { compareRows } from "./compareRows";

const house = (score: number, open: number, over: Partial<BuildingPassportDTO["building"]> = {}) =>
  ({
    building: { id: "x", address: "ул. Тестовая, 1", condition: null, areaM2: null, floors: 5, yearBuilt: null, managementCompany: null, ...over },
    openIssues: Array.from({ length: open }, () => ({})),
    resolvedIssues: [],
    works: [],
    bills: [],
    health: { score, level: "good", label: "Всё хорошо", parts: [] },
  }) as unknown as BuildingPassportDTO;

const rows = (a: BuildingPassportDTO, b: BuildingPassportDTO) => Object.fromEntries(compareRows(a, b).map((r) => [r.label, r]));

const r = rows(house(90, 1, { condition: "Ветхий" }), house(70, 3, { managementCompany: { id: "uk", name: "ООО «УК»", ogrn: null, isDemo: false } }));
assert.equal(r["Здоровье дома"].better, "a");
assert.equal(r["Открытые проблемы"].better, "a", "fewer open issues wins");
assert.equal(r["Состояние"].a, "ветхий");
assert.equal(r["Состояние"].b, "—");
assert.deepEqual(r["Состояние"].alert, { a: true, b: false });
assert.equal(r["Управляющая компания"].a, "не выбрана");
assert.equal(r["Управляющая компания"].b, "ООО «УК»");
assert.equal(r["Этажей"].better, null, "no winner for plain facts");

const tie = rows(house(80, 2), house(80, 2));
assert.equal(tie["Здоровье дома"].better, null);
assert.equal(tie["Последняя квитанция"].a, "—");
console.log("compareRows: ok");
