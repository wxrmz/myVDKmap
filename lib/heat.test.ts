import assert from "node:assert/strict";
import { heatGrid, isStormIssue } from "./heat";

assert.deepEqual(heatGrid([]), []);

const grid = heatGrid([
  { lat: 43.1150, lng: 131.8850 },
  { lat: 43.1154, lng: 131.8852 },
  { lat: 43.1330, lng: 131.8850 },
]);
assert.equal(grid.length, 2);
assert.equal(grid[0].count, 2, "busiest cell first");
assert.ok(Math.abs(grid[0].lat - 43.1152) < 1e-9, "cell sits at the mean of its points");
assert.equal(grid[1].count, 1);
assert.equal(heatGrid([{ lat: 43.1, lng: 131.9 }, { lat: 43.1, lng: 131.95 }]).length, 2, "~4 km east is another cell");

const now = Date.parse("2026-11-15T12:00:00Z");
const ago = (h: number) => new Date(now - h * 3600_000).toISOString();
assert.equal(isStormIssue({ category: "flooding", createdAt: ago(1) }, now), true);
assert.equal(isStormIssue({ category: "road", createdAt: ago(72) }, now), true, "72 hours is still in");
assert.equal(isStormIssue({ category: "yard", createdAt: ago(73) }, now), false, "older than 3 days");
assert.equal(isStormIssue({ category: "elevator", createdAt: ago(1) }, now), false, "not a weather category");

console.log("heat: ok");
