import assert from "node:assert/strict";
import { computeHealth } from "@/lib/health";

const now = new Date("2026-11-12T12:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
const issue = (severity: number, days: number, status = "new") => ({ severity, status, createdAt: daysAgo(days) });
const many = (n: number) => Array.from({ length: n }, () => issue(1, 0));

assert.deepEqual(computeHealth({ issues: [] }, now), { score: 100, level: "good", label: "Всё хорошо", parts: [] });

assert.equal(computeHealth({ issues: [issue(1, 0)] }, now).score, 94);
assert.equal(computeHealth({ issues: [issue(2, 0)] }, now).score, 90);
assert.equal(computeHealth({ issues: [issue(3, 0)] }, now).score, 85);
assert.equal(computeHealth({ issues: [issue(2, 45)] }, now).score, 85);
assert.equal(computeHealth({ issues: [issue(3, 400)] }, now).score, 70);
assert.equal(computeHealth({ issues: [issue(3, 400, "resolved")] }, now).score, 100);

assert.equal(computeHealth({ issues: [], yearBuilt: 2021 }, now).score, 100);
assert.equal(computeHealth({ issues: [], yearBuilt: 1978 }, now).score, 83);
assert.equal(computeHealth({ issues: [], yearBuilt: 1900 }, now).score, 80);
assert.equal(computeHealth({ issues: [], yearBuilt: null }, now).score, 100);

assert.equal(computeHealth({ issues: [issue(3, 400), issue(3, 400)] }, now).level, "bad");
assert.equal(computeHealth({ issues: [issue(3, 400), issue(3, 400)] }, now).label, "Нужно внимание");
assert.equal(computeHealth({ issues: [issue(3, 400)] }, now).label, "Есть проблемы");
assert.equal(computeHealth({ issues: many(7) }, now).score, 58);
assert.equal(computeHealth({ issues: many(9) }, now).score, 46);
assert.equal(computeHealth({ issues: many(30) }, now).score, 0);

assert.deepEqual(computeHealth({ issues: [], condition: "Аварийный" }, now), { score: 40, level: "bad", label: "Нужно внимание", parts: ["Дом признан аварийным"] });
assert.equal(computeHealth({ issues: [], condition: "Ветхий" }, now).label, "Есть проблемы");
assert.equal(computeHealth({ issues: [], condition: "Исправный" }, now).score, 100);

const parts = (n: number) => computeHealth({ issues: many(n) }, now).parts[0];
assert.equal(parts(1), "1 открытая жалоба");
assert.equal(parts(2), "2 открытые жалобы");
assert.equal(parts(5), "5 открытых жалоб");
assert.equal(parts(11), "11 открытых жалоб");
assert.equal(parts(21), "21 открытая жалоба");
assert.equal(parts(22), "22 открытые жалобы");
assert.deepEqual(computeHealth({ issues: [issue(2, 45)], yearBuilt: 1978 }, now).parts, [
  "1 открытая жалоба",
  "Жалобы долго не решают",
  "Дому 48 лет",
]);
assert.deepEqual(computeHealth({ issues: [issue(2, 10)] }, now).parts, ["1 открытая жалоба"]);
const ageLabel = (year: number) => computeHealth({ issues: [], yearBuilt: year }, now).parts[0];
assert.equal(ageLabel(2005), "Дому 21 год");
assert.equal(ageLabel(2004), "Дому 22 года");
assert.equal(ageLabel(2015), "Дому 11 лет");
assert.equal(ageLabel(2023), undefined);

console.log("health: ok");
