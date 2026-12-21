import assert from "node:assert/strict";
import { appealLetter } from "./appealLetter";

const issue = {
  id: "abc",
  title: "Яма у подъезда",
  description: "Глубокая яма, машины бьют колёса.",
  address: "ул. Тестовая, 1",
  lat: 43.1,
  lng: 131.9,
  createdAt: "2026-11-01T03:00:00.000Z",
  reports: 2,
  supports: 3,
  photoUrl: "/api/issues/abc/photo",
};
const { subject, body } = appealLetter(issue, "https://example.ru");

assert.equal(subject, "Яма у подъезда — ул. Тестовая, 1");
assert.ok(body.includes("Адрес: ул. Тестовая, 1."));
assert.ok(body.includes(issue.description));
assert.ok(body.includes("1 ноября 2026"));
assert.ok(body.includes("Её подтверждают 4 жителя."));
assert.ok(body.includes("https://example.ru/issue/abc"));
assert.ok(body.includes("Фото: https://example.ru/api/issues/abc/photo"));
assert.ok(body.includes("Прошу устранить проблему"));

const lone = appealLetter({ ...issue, address: undefined, reports: 1, supports: 0, photoUrl: null }, "https://example.ru").body;
assert.ok(lone.includes("точка на карте 43.10000, 131.90000"), "no house: the point");
assert.ok(!lone.includes("подтверждают"), "one resident: no count");
assert.ok(!lone.includes("Фото:"), "no photo: no line");

console.log("appealLetter: ok");
