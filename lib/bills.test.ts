import assert from "node:assert/strict";
import { billChecks, billInsights, lineDeltas, meterReminder, outageNotes, winterForecast } from "./bills";

const good = [
  { name: "Горячее водоснабжение", amount: 538.9, unit: "м³", volume: 2, tariff: 269.45 },
  { name: "Холодное водоснабжение", amount: 160.32, unit: "м³", volume: 3, tariff: 53.44 },
  { name: "Водоотведение", amount: 208.4, unit: "м³", volume: 5, tariff: 41.68 },
  { name: "в т. ч. Холодная вода", amount: 10 },
];
const ok = billChecks(good, 907.62);
assert.ok(ok.every((c) => c.ok), JSON.stringify(ok));
assert.equal(ok.length, 3);

const bad = billChecks(
  [
    { name: "Горячее водоснабжение", amount: 600, volume: 2, tariff: 269.45 },
    { name: "Холодное водоснабжение", amount: 160.32, volume: 3, tariff: 53.44 },
    { name: "Водоотведение", amount: 250.08, volume: 6, tariff: 41.68 },
    { name: "Домофон", amount: 60 },
    { name: "Домофон", amount: 60 },
  ],
  1200,
);
assert.equal(bad.filter((c) => !c.ok).length, 4, JSON.stringify(bad));
assert.match(bad[0].text, /разница 69,60/);

const deltas = lineDeltas([{ name: "Отопление", amount: 1100 }, { name: "Домофон", amount: 60 }], [{ name: "отопление", amount: 1000 }]);
assert.deepEqual(deltas.map((d) => d.delta), [10, undefined]);

const insights = billInsights(good, 907.62, [
  { period: "2026-08", total: 800 },
  { period: "2026-09", total: 1000 },
  { period: "2026-10", total: 907.62 },
], "2026-10");
assert.equal(insights.length, 3, insights.join("\n"));
assert.match(insights[0], /Горячее водоснабжение.*59 %/);
assert.match(insights[1], /сентябрь 2026\): −92,38 ₽ \(−9 %\)/);
assert.match(insights[2], /2 прошлых месяца — 900,00 ₽, этот месяц на 1 % дороже/);
assert.deepEqual(billInsights([], 0, []), []);


const kinds = ["cold", "hot"] as const;
assert.deepEqual(meterReminder(20, kinds, [], Date.parse("2026-11-19T15:00:00Z")), { due: ["cold", "hot"] });
assert.deepEqual(meterReminder(20, kinds, [], Date.parse("2026-11-19T13:00:00Z")), { next: "2026-11-20" });
assert.deepEqual(meterReminder(20, kinds, [{ kind: "cold", date: "2026-11-02T00:00:00Z" }], Date.parse("2026-11-22T00:00:00Z")), { due: ["hot"] });
assert.deepEqual(
  meterReminder(20, kinds, [{ kind: "cold", date: "2026-11-02T00:00:00Z" }, { kind: "hot", date: "2026-11-21T00:00:00Z" }], Date.parse("2026-11-22T00:00:00Z")),
  { next: "2026-12-20" },
);
assert.deepEqual(meterReminder(28, kinds, [], Date.parse("2026-12-30T00:00:00Z")), { due: ["cold", "hot"] });
assert.deepEqual(meterReminder(20, kinds, [], Date.parse("2026-12-27T00:00:00Z")), { next: "2027-01-20" });

const nov = Date.parse("2026-11-15T00:00:00Z");
assert.equal(winterForecast([{ period: "2026-10", total: 5000 }], nov), null);
const w = winterForecast(
  [
    { period: "2025-12", total: 9000 },
    { period: "2026-01", total: 10000 },
    { period: "2026-02", total: 11000 },
    { period: "2025-10", total: 4000 },
    { period: "2026-10", total: 4400 },
  ],
  nov,
)!;
assert.deepEqual(w, { perMonth: 11000, lastWinter: 10000, months: 3, ratio: 1.1, pairs: 1 });
assert.equal(winterForecast([{ period: "2025-12", total: 9000 }], Date.parse("2027-01-10T00:00:00Z"))?.perMonth, 9000);
assert.equal(winterForecast([{ period: "2025-12", total: 9000 }], Date.parse("2027-03-10T00:00:00Z")), null);
assert.equal(winterForecast([{ period: "2025-12", total: 9000 }], Date.parse("2026-12-10T00:00:00Z"))?.perMonth, 9000);

const works = [
  { kind: "utility_outage", title: "Ремонт водопровода на Русской", startDate: "2026-09-29T00:00:00Z", endDate: "2026-10-01T00:00:00Z", affectsBuilding: true },
  { kind: "utility_outage", title: "Авария на теплотрассе", startDate: "2026-08-01T00:00:00Z", endDate: null, affectsBuilding: true },
  { kind: "utility_outage", title: "Без света", startDate: "2026-10-05T00:00:00Z", endDate: null, affectsBuilding: false },
  { kind: "road", title: "Ремонт дороги", startDate: "2026-10-05T00:00:00Z", endDate: null, affectsBuilding: true },
];
assert.deepEqual(outageNotes("2026-10", works), [
  "В сентябре у дома отключали воду на 3 дня — проверьте, есть ли перерасчёт в квитанции.",
]);
assert.deepEqual(outageNotes("2026-07", works), []);
assert.deepEqual(outageNotes("2026-08", works), ["В августе у дома отключали тепло — проверьте, есть ли перерасчёт в квитанции."]);
assert.equal(outageNotes("2026-12", works).length, 0);
console.log("bills: ok");
