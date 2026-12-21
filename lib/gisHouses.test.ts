import assert from "node:assert/strict";
import { houseKey } from "./addressKey";
import { gisAddressKey } from "./gisHouses";

assert.equal(gisAddressKey("690001, Приморский край, г. Владивосток, ул. Абрекская, д. 8в"), houseKey("ул. Абрекская", "8В"));
assert.equal(gisAddressKey("690091, Приморский край, г. Владивосток, ул. Нейбута, д. 2А, корп. 3"), houseKey("ул. Нейбута", "2А к3"));
assert.equal(gisAddressKey("690000, Приморский край, г. Владивосток, пр-кт. Красного Знамени, д. 10"), houseKey("пр. Красного Знамени", "10"));
assert.equal(gisAddressKey("690000, Приморский край, г. Владивосток, п. Трудовое, ул. Лермонтова, д. 68Б"), houseKey("ул. Лермонтова", "68Б"));
assert.equal(gisAddressKey("690000, Приморский край, г. Владивосток, ул. Абрекская"), null, "no house number");
console.log("gisHouses: ok");
