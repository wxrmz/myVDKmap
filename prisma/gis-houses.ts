import { createReadStream, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { gisAddressKey, type GisHouses } from "../lib/gisHouses";

const dir = process.argv[2] ?? ".cache/gis";
const files = readdirSync(dir).filter((f) => f.endsWith(".csv") && f.includes("Примор"));
if (!files.length) throw new Error(`В ${dir} нет CSV ГИС ЖКХ по Приморскому краю`);
const date = files[0].match(/\d{2}-\d{2}-\d{4}/)?.[0] ?? "";

const FORMS: [RegExp, string][] = [
  [/^ОБЩЕСТВО С ОГРАНИЧЕННОЙ ОТВЕТСТВЕННОСТЬЮ/i, "ООО"],
  [/^ТОВАРИЩЕСТВО СОБСТВЕННИКОВ (ЖИЛЬЯ|НЕДВИЖИМОСТИ)/i, "ТСЖ"],
  [/^ЖИЛИЩНО-СТРОИТЕЛЬНЫЙ КООПЕРАТИВ/i, "ЖСК"],
  [/^АКЦИОНЕРНОЕ ОБЩЕСТВО/i, "АО"],
  [/^МУНИЦИПАЛЬНОЕ УНИТАРНОЕ ПРЕДПРИЯТИЕ/i, "МУП"],
];
function companyName(raw: string) {
  let s = raw.replace(/^"|"$/g, "").replace(/""/g, '"').trim();
  for (const [re, short] of FORMS) s = s.replace(re, short);
  s = s.replace(/(^|[\s(])"/g, "$1«").replace(/"/g, "»");
  const open = (s.match(/«/g)?.length ?? 0) - (s.match(/»/g)?.length ?? 0);
  return s + "»".repeat(Math.max(0, open));
}

async function main() {
  const out: GisHouses = { date, companies: {}, houses: {} };
  let rows = 0;
  for (const f of files) {
    for await (const line of createInterface({ input: createReadStream(join(dir, f)) })) {
      const c = line.split("|");
      if (c[17] || !c[0].includes("г. Владивосток")) continue;
      const key = gisAddressKey(c[0]);
      if (!key) continue;
      rows++;
      const ogrn = /^\d{13}$/.test(c[5]) ? c[5] : null;
      if (ogrn && !out.companies[ogrn]) out.companies[ogrn] = companyName(c[7]);
      const area = Math.round(Number(c[10])) || null;
      const prev = out.houses[key];
      if (!prev || (!prev[0] && ogrn)) out.houses[key] = [ogrn, c[9] || null, area];
    }
  }
  writeFileSync("prisma/gis-houses.json", JSON.stringify(out));
  console.log(`${date}: ${rows} rows, ${Object.keys(out.houses).length} houses, ${Object.keys(out.companies).length} companies`);
}
main();
