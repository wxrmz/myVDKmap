import { norm } from "@/lib/utils";

export const words = (s: string) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

export const houseNumberKey = (n: string) =>
  norm(n)
    .replace(/корпус|корп\.?/g, "к")
    .replace(/строение|стр\.?|ст(?=\d)/g, "с")
    .replace(/[\s.]/g, "");

const STREET_TYPES = new Set(["адмирала", "улица", "переулок", "проспект", "площадь", "бульвар", "набережная", "шоссе", "проезд", "тупик", "наб", "пер", "просп", "пркт", "бул", "туп"]);
export const streetKey = (s: string) =>
  words(s)
    .filter((w) => !STREET_TYPES.has(w) && (w.length > 2 || /\d/.test(w)))
    .sort()
    .join(" ");

export const houseKey = (street: string, number: string) => `${streetKey(street)}|${houseNumberKey(number)}`;
