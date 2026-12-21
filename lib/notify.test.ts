import assert from "node:assert/strict";
import { digestMessage, isAwake, isMorning, isStarting, issueMessage, meterMessage, workMessage, worksToday } from "./notify";

const now = new Date("2026-11-15T23:30:00Z");
const vl = (day: string) => new Date(`${day}T12:00:00+10:00`);
const work = (id: string, start: string, end: string | null, kind = "road") => ({
  id,
  title: `Работа ${id} <тест>`,
  kind,
  plainSummary: "Объезд по соседней улице.",
  startDate: vl(start),
  endDate: end ? vl(end) : null,
});

const today = work("today", "2026-11-16", "2026-11-17");
const tomorrow = work("tomorrow", "2026-11-17", null);
const inTwo = work("in-two", "2026-11-18", "2026-11-20", "utility_outage");
const inThree = work("in-three", "2026-11-19", null);
const running = work("running", "2026-11-01", "2026-11-30");
const over = work("over", "2026-11-01", "2026-11-15");

assert.deepEqual(
  [today, tomorrow, inTwo, inThree, running, over].filter((w) => isStarting(w, now)).map((w) => w.id),
  ["today", "tomorrow", "in-two"],
  "announced: starts today or within two days by the Vladivostok calendar",
);

const { current, soon } = worksToday([running, over, today, tomorrow, inTwo, inThree, work("cut", "2026-11-10", null, "utility_outage")], now);
assert.deepEqual(current.map((w) => w.id), ["cut", "running", "today"], "going on today, outages first; an ended work is out");
assert.deepEqual(soon.map((w) => w.id), ["in-two", "tomorrow"], "starting within two days, outages first");

assert.equal(isMorning(new Date("2026-11-15T21:59:00Z")), false, "07:59 in Vladivostok");
assert.equal(isMorning(new Date("2026-11-15T22:00:00Z")), true, "08:00 in Vladivostok");
assert.equal(isAwake(new Date("2026-11-15T11:59:00Z")), true, "21:59 in Vladivostok");
assert.equal(isAwake(new Date("2026-11-15T12:00:00Z")), false, "22:00 in Vladivostok: quiet night");

const house = { id: "b-1", address: "ул. Тестовая, 1" };
const site = "https://example.test";
const msg = workMessage(inTwo, [house], now, site);
assert.match(msg, /^<b>Послезавтра — отключение у дома ул\. Тестовая, 1<\/b>/, "when and what come first");
assert.ok(msg.includes("&lt;тест&gt;"), "titles are escaped for HTML");
assert.ok(msg.includes('href="https://example.test/house/b-1"'), "links to the house passport");
assert.ok(!workMessage(inTwo, [house], now, "").includes("href"), "no site address: no link");
assert.match(workMessage(today, [house, { id: "b-2", address: "ул. Тестовая, 3" }], now, ""), /^<b>Сегодня — ремонт дороги у ваших домов: ул\. Тестовая, 1, ул\. Тестовая, 3<\/b>/);

assert.match(issueMessage({ id: "iss-1", title: "Яма", category: "road", kind: "accident" }, house.address, site), /^<b>Авария у дома .*\nДорога: Яма\n<a href="https:\/\/example\.test\/issue\/iss-1">/);
assert.match(meterMessage(20), /^Сегодня 20-е/);

const quiet = { ...house, current: [], soon: [], open: 0 };
assert.equal(digestMessage([quiet], site, true), null, "nothing to tell: no digest");
const digest = digestMessage([quiet, { id: "b-2", address: "ул. Тестовая, 3", current: [running], soon: [inTwo], open: 2 }], "", true)!;
assert.ok(digest.startsWith("<b>Доброе утро! Что у ваших домов сегодня</b>"));
assert.ok(!digest.includes("Тестовая, 1"), "a quiet house is left out");
assert.ok(digest.includes("Идёт: Работа running") && digest.includes("Скоро отключение: Работа in-two") && digest.includes("Открытых проблем: 2"));
assert.ok(!digestMessage([{ ...quiet, open: 1 }], "", false)!.includes("Доброе утро"), "«/сегодня» has no greeting");

const many = Array.from({ length: 80 }, (_, i) => ({ ...quiet, id: `h${i}`, address: `ул. Очень длинная тестовая, ${i}`, open: 1 }));
const long = digestMessage(many, site, true)!;
assert.ok(long.length < 4096, "fits one Telegram message");
assert.match(long, /И ещё \d+ дом(а|ов)? — подробнее на сайте\.$/);

console.log("notify: ok");
