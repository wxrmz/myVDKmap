import assert from "node:assert/strict";
import { prisma } from "@/lib/db";
import { houseKey, houseNumberKey, streetKey } from "@/lib/addressKey";
import { houseAt, houseFromGis, unsafeHouses } from "@/lib/search";

async function main() {
  assert.equal(houseNumberKey("2А корп. 3"), houseNumberKey("2а к3"));
  assert.equal(houseNumberKey("19 стр1"), houseNumberKey("19 с1"));
  assert.notEqual(houseNumberKey("19"), houseNumberKey("19А"));
  assert.equal(streetKey("Алеутская улица"), streetKey("ул. Алеутская"));
  assert.equal(streetKey("Краснознамённый переулок"), streetKey("пер. Краснознаменный"));
  assert.equal(streetKey("проспект 100-летия Владивостока"), streetKey("пр-т 100-летия Владивостока"));
  assert.equal(streetKey("ул. Адмирала Невельского"), streetKey("ул. Невельского"));

  const id = await houseAt(43.115469, 131.881576, "Алеутская улица", "19");
  assert.ok(id, "Алеутская, 19 found");
  assert.equal(await houseAt(43.115469, 131.881576, "Алеутская улица", "99"), null);
  assert.equal(await houseAt(43.125469, 131.881576, "Алеутская улица", "19"), null);
  assert.equal(await houseAt(43.115469, 131.881576, "Светланская улица", "19"), null);

  assert.equal(await houseFromGis({ id: "1", lat: 43.115469, lng: 131.881576, street: "Алеутская улица", number: "19" }), id);
  const made = await houseFromGis({ id: "999000111", lat: 43.115469, lng: 131.881576, street: "Тестовая улица", number: "1" });
  assert.equal(made, "gis-999000111");
  await prisma.building.delete({ where: { id: made } });
  assert.equal(await houseFromGis({ id: "999000112", lat: 42.95, lng: 131.75, street: "Тестовая улица", number: "1" }), null);
  const unsafe = unsafeHouses();
  assert.ok(unsafe.length > 100, `unsafe houses: ${unsafe.length}`);
  assert.ok(unsafe.every((h) => h.condition === "Аварийный" || h.condition === "Ветхий"));
  assert.equal(new Set(unsafe.map((h) => houseKey(...(h.address.split(", ") as [string, string])))).size, unsafe.length);
  assert.ok(unsafe.some((h) => h.address === "ул. Посьетская, 43" && h.condition === "Ветхий"));
  console.log("houses: ok");
}

main();
