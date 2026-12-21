import assert from "node:assert/strict";
import { median, shareRows, SharedBillRow } from "./billShare";

assert.equal(median([3, 1, 2]), 2);
assert.equal(median([4, 1, 3, 2]), 2.5);

const rows = shareRows([
  { buildingId: "a", period: "2026-10", total: 100, savedAt: "2026-11-01" },
  { buildingId: "a", kind: "housing", period: "2026-10", total: 120, savedAt: "2026-11-02" },
  { buildingId: "a", kind: "power", period: "2026-10", total: 50, savedAt: "2026-11-01" },
  { period: "2026-10", total: 70, savedAt: "2026-11-01" },
  { buildingId: "a", total: 70, savedAt: "2026-11-01" },
]);
assert.deepEqual(rows, [
  { buildingId: "a", kind: "housing", period: "2026-10", total: 120 },
  { buildingId: "a", kind: "power", period: "2026-10", total: 50 },
]);
assert.ok(!SharedBillRow.safeParse({ buildingId: "a", kind: "housing", period: "2026-13", total: 1 }).success);

console.log("billShare: ok");
