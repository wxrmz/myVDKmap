import assert from "node:assert/strict";
import { mergeFeed, workPhase, type FeedItem } from "./feed";

const DAY = 86_400_000;
const now = Date.parse("2026-11-15T03:00:00Z");
const d = (days: number) => new Date(now + days * DAY);

assert.deepEqual(workPhase(d(3), d(10), now), { kind: "work_soon", at: now - 4 * DAY });
assert.equal(workPhase(d(8), null, now), null, "more than a week ahead");
assert.deepEqual(workPhase(d(-2), d(5), now), { kind: "work_now", at: now - 2 * DAY });
assert.equal(workPhase(d(-2), null, now)?.kind, "work_now", "open-ended");
assert.equal(workPhase(d(-2), new Date(now), now)?.kind, "work_now", "ends today: still on");
assert.deepEqual(workPhase(d(-10), d(-3), now), { kind: "work_done", at: now - 3 * DAY });
assert.equal(workPhase(d(-30), d(-8), now), null, "ended more than a week ago");

const item = (id: string, at: string): FeedItem => ({ id, kind: "issue_new", at, houseId: "h", address: "a", title: id, text: "", href: "/" });
const merged = mergeFeed([item("a", "2026-11-01T00:00:00Z"), item("b", "2026-11-10T00:00:00Z"), { ...item("a", "2026-11-12T00:00:00Z"), houseId: "h2" }]);
assert.deepEqual(merged.map((i) => [i.id, i.houseId]), [["b", "h"], ["a", "h"]], "newest first, first copy of an id kept");
assert.equal(mergeFeed(Array.from({ length: 60 }, (_, n) => item(String(n), new Date(now - n * DAY).toISOString()))).length, 50);

console.log("feed: ok");
