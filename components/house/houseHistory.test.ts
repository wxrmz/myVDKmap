import assert from "node:assert/strict";
import { houseHistory } from "./houseHistory";

const now = new Date("2026-12-20T03:00:00Z");
const h = houseHistory(
  [{ createdAt: "2026-12-01T10:00:00Z" }, { createdAt: "2026-11-30T15:30:00Z" }, { createdAt: "2026-05-10T00:00:00Z" }],
  [{ startDate: "2026-07-02T00:00:00Z" }],
  now,
)!;
assert.deepEqual(h.map((m) => m.period), ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
assert.deepEqual(h.map((m) => m.issues), [0, 0, 0, 0, 0, 2]);
assert.deepEqual(h.map((m) => m.works), [1, 0, 0, 0, 0, 0]);
assert.equal(h[5].label, "Декабрь 2026");
assert.equal(h[5].short, "дек");
assert.deepEqual(houseHistory([{ createdAt: "2025-11-15T00:00:00Z" }], [], new Date("2026-01-10T00:00:00Z"), 3)!.map((m) => m.period), ["2025-11", "2025-12", "2026-01"]);
assert.equal(houseHistory([{ createdAt: "2026-01-01T00:00:00Z" }], [], now), null, "nothing in the window");
console.log("houseHistory: ok");
