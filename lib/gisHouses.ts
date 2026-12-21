import { readFileSync } from "node:fs";
import { join } from "node:path";
import { houseKey } from "@/lib/addressKey";

type GisHouse = [ogrn: string | null, condition: string | null, areaM2: number | null];
export interface GisHouses {
  date: string;
  companies: Record<string, string>;
  houses: Record<string, GisHouse>;
}

export function gisAddressKey(address: string): string | null {
  const parts = address.slice(address.indexOf("г. Владивосток")).split(", ").slice(1);
  const at = parts.findIndex((p) => p.startsWith("д. "));
  if (at < 1) return null;
  return houseKey(parts[at - 1], [parts[at].slice(3), ...parts.slice(at + 1)].join(" "));
}

const UNSAFE = ["Аварийный", "Ветхий"] as const;
type UnsafeCondition = (typeof UNSAFE)[number];
export const isUnsafe = (condition: string | null): condition is UnsafeCondition => UNSAFE.some((c) => c === condition);

export const companyId = (ogrn: string) => `uk-${ogrn}`;

let cache: GisHouses | undefined;
export const gisHouses = () => (cache ??= JSON.parse(readFileSync(join(process.cwd(), "prisma/gis-houses.json"), "utf8")) as GisHouses);

export function gisHouseFacts(address: string) {
  const i = address.indexOf(",");
  if (i < 0) return null;
  const h = gisHouses().houses[houseKey(address.slice(0, i), address.slice(i + 1))];
  if (!h) return null;
  const [ogrn, condition, areaM2] = h;
  return { managementCompanyId: ogrn ? companyId(ogrn) : null, condition, areaM2 };
}
