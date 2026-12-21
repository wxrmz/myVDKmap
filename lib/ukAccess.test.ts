import assert from "node:assert/strict";
import { canAnswer, dueAtFromDay, isOverdue } from "./ukAccess";

const staff = { role: "uk", managementCompanyId: "uk-1" };
const real = (companyId: string | null | undefined) => ({ companyId, isExample: false });
assert.equal(canAnswer(staff, false, real("uk-1")), true);
assert.equal(canAnswer(staff, false, real("uk-2")), false, "another company's house");
assert.equal(canAnswer(staff, false, real(null)), false, "house without a company");
assert.equal(canAnswer(staff, false, real(undefined)), false, "issue without a house");
assert.equal(canAnswer(staff, false, { companyId: "uk-1", isExample: true }), false, "a real company never answers a sample");
assert.equal(canAnswer({ role: "resident", managementCompanyId: "uk-1" }, false, real("uk-1")), false, "residents never answer");
assert.equal(canAnswer({ role: "uk", managementCompanyId: null }, false, real(null)), false, "staff without a company");
const demo = { role: "uk", managementCompanyId: "uk-demo" };
assert.equal(canAnswer(demo, true, { companyId: "uk-1", isExample: true }), true, "the demo answers samples at any house");
assert.equal(canAnswer(demo, true, real("uk-1")), false, "the demo never answers a real issue");

assert.equal(dueAtFromDay("2026-11-20").toISOString(), "2026-11-20T13:59:59.000Z");

const now = Date.parse("2026-11-15T00:00:00Z");
assert.equal(isOverdue("2026-11-14T00:00:00Z", "in_progress", now), true);
assert.equal(isOverdue("2026-11-14T00:00:00Z", "resolved", now), false, "resolved is never overdue");
assert.equal(isOverdue("2026-11-16T00:00:00Z", "new", now), false);
assert.equal(isOverdue(null, "new", now), false);

console.log("ukAccess: ok");
