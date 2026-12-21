import assert from "node:assert/strict";
import { matchDuplicate } from "./duplicates";

const now = new Date("2026-11-15T00:00:00Z");
const day = 86_400_000;
const base = { lat: 43.1, lng: 131.9, category: "roads", buildingId: null as string | null, status: "new", duplicateOfId: null as string | null };
const issue = (id: string, over: Partial<typeof base> & { daysAgo?: number } = {}) => ({
  ...base,
  ...over,
  id,
  createdAt: new Date(now.getTime() - (over.daysAgo ?? 1) * day),
});
const report = { lat: 43.1, lng: 131.9, category: "roads", buildingId: null };
const north = (m: number) => 43.1 + m / 111_195;

assert.equal(matchDuplicate(report, [], now), null);
assert.equal(matchDuplicate(report, [issue("a", { lat: north(50) })], now)?.id, "a", "50 m away is the same place");
assert.equal(matchDuplicate(report, [issue("a", { lat: north(70) })], now), null, "70 m away is another place");
assert.equal(matchDuplicate(report, [issue("a", { category: "yard" })], now), null, "another category");
assert.equal(matchDuplicate(report, [issue("a", { status: "resolved" })], now), null, "resolved ones do not count");
assert.equal(matchDuplicate(report, [issue("a", { duplicateOfId: "x" })], now), null, "a duplicate is never the original");
assert.equal(matchDuplicate(report, [issue("a", { daysAgo: 31 })], now), null, "older than 30 days");
assert.equal(
  matchDuplicate({ ...report, buildingId: "b1" }, [issue("a", { buildingId: "b1", lat: north(200) })], now)?.id,
  "a",
  "the same house, however far the points",
);
assert.equal(matchDuplicate(report, [issue("a", { buildingId: null, lat: north(200) })], now), null, "no house: only distance");
assert.equal(matchDuplicate(report, [issue("new", { daysAgo: 1 }), issue("old", { daysAgo: 5 })], now)?.id, "old", "the earliest wins");

console.log("duplicates: ok");
