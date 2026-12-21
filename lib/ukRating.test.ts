import assert from "node:assert/strict";
import { ukRating, type RatingIssue } from "./ukRating";

const d = (day: number) => new Date(Date.UTC(2026, 10, day));
const issue = (id: string, companyId: string | null, status = "new", extra: Partial<RatingIssue> = {}): RatingIssue => ({
  id, companyId, status, createdAt: d(1), dueAt: null, duplicateOfId: null, ...extra,
});
const companies = [
  { id: "a", name: "А" },
  { id: "b", name: "Б" },
  { id: "c", name: "В" },
];
const issues = [
  issue("a1", "a", "resolved"), issue("a2", "a"), issue("a3", "a", "new", { dueAt: d(5) }), issue("a4", "a", "resolved", { dueAt: d(5) }),
  issue("a5", "a", "new", { duplicateOfId: "a1" }),
  issue("b1", "b", "resolved"), issue("b2", "b"), issue("b3", "b", "in_progress", { dueAt: d(30) }), issue("b4", "b", "resolved"),
  issue("c1", "c", "resolved"), issue("c2", "c", "resolved"),
  issue("x", null),
];
const replies = [
  { issueId: "a1", createdAt: d(4) }, { issueId: "a1", createdAt: d(2) }, { issueId: "a2", createdAt: d(5) },
  { issueId: "b1", createdAt: d(2) },
];
const rows = ukRating(companies, issues, replies, d(10));

assert.deepEqual(rows.map((r) => r.id), ["b", "a", "c"], "same share: faster reply first; few issues last");
const a = rows.find((r) => r.id === "a")!;
assert.equal(a.total, 4, "duplicates skipped");
assert.deepEqual(a.stats, { resolvedShare: 0.5, medianReplyDays: 2.5, overdue: 1 }, "first reply only; resolved not overdue");
assert.equal(rows.find((r) => r.id === "b")!.stats!.overdue, 0, "future deadline is not overdue");
assert.equal(rows.find((r) => r.id === "c")!.stats, null, "fewer than 3 issues: мало данных");
assert.equal(ukRating(companies, [issue("a1", "a"), issue("a2", "a"), issue("a3", "a")], [])[0].stats!.medianReplyDays, null);
console.log("ukRating ok");
