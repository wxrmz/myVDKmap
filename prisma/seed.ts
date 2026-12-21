import "dotenv/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { booleanPointInPolygon, point } from "@turf/turf";
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";
import { prisma } from "@/lib/db";
import { DEMO_BILLS, DEMO_BUILDING_ID } from "@/lib/fixtures/bills";
import { DEMO_DOCUMENTS } from "@/lib/fixtures/documents";
import { companyId, gisHouseFacts, gisHouses } from "@/lib/gisHouses";
import { norm } from "@/lib/utils";
import { pickHouses, splitAddress, type HouseSpot } from "@/lib/worksFeed";
import { WORK_KINDS, type IssueCategory, type IssueStatus, type Severity, type WorkKind } from "@/lib/types";

const SALT = "myVDKmap-seed-v1";
const NOW = Date.parse("2026-11-12T12:00:00Z");
const DAY = 86_400_000;
const BUILDINGS_PER_MICRODISTRICT = 16;

function fnv1a(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(fnv1a(SALT));
const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

const root = join(__dirname, "..");
const readJson = <T>(p: string): T => JSON.parse(readFileSync(join(root, p), "utf8")) as T;

interface SeedJson {
  districts: {
    id: string;
    name: string;
    population: number;
    population_year: number;
    color: string;
    microdistricts: { id: string; name: string; center: [number, number] }[];
  }[];
  residential_complexes: {
    id: string;
    name: string;
    developer?: string | null;
    street?: string | null;
    status: string;
    floors?: string | null;
    note?: string | null;
    microdistrict: string;
  }[];
  authorities: { id: string; name: string; handles: string[] }[];
}
interface OsmBuilding {
  osmId: number;
  street: string | null;
  housenumber: string | null;
  lat: number;
  lng: number;
  floors: number | null;
  yearBuilt: number | null;
  wallMaterial?: string | null;
  apartments: number | null;
}
type AddressPoint = [osmId: number, street: string, number: string, lat: number, lng: number, floors: number | null];

const seed = readJson<SeedJson>("data/vladivostok_seed.json");
const districtShapes = readJson<FeatureCollection<Polygon | MultiPolygon, { id: string }>>("public/geo/districts.geojson").features;
const complexGeo = readJson<Record<string, { lat: number; lng: number; source: string; polygons?: unknown }>>("public/geo/complexes.json");
const complexOsm = readJson<{ complexes: Record<string, OsmBuilding[]> }>("data/osm-complex-buildings.json").complexes;
const osmBuildings = readJson<{ buildings: OsmBuilding[] }>("data/osm-buildings.json").buildings;
const addressPoints = readJson<{ points: AddressPoint[] }>("data/osm-address-points.json").points;

const districtOf = (lat: number, lng: number) =>
  districtShapes.find((f: Feature<Polygon | MultiPolygon, { id: string }>) => booleanPointInPolygon(point([lng, lat]), f))
    ?.properties.id ?? null;

type BuildingRow = {
  id: string;
  address: string;
  lat: number;
  lng: number;
  floors: number | null;
  yearBuilt: number | null;
  wallMaterial: string | null;
  apartments: number | null;
  complexId: string | null;
  microdistrictId: string;
};

const microdistricts = seed.districts.flatMap((d) =>
  d.microdistricts.flatMap((m) => {
    const districtId = districtOf(m.center[0], m.center[1]);
    return districtId ? [{ id: m.id, name: m.name, districtId, center: m.center }] : [];
  }),
);
const microById = new Map(microdistricts.map((m) => [m.id, m]));
const nearestMicro = (lat: number, lng: number, districtId: string) =>
  microdistricts
    .filter((m) => m.districtId === districtId)
    .sort((a, b) => (a.center[0] - lat) ** 2 + (a.center[1] - lng) ** 2 - ((b.center[0] - lat) ** 2 + (b.center[1] - lng) ** 2))[0];

const singleFloors = (f: string | null | undefined) => (f && /^\d+$/.test(f) ? Number(f) : null);
const hasNumber = (street: string | null | undefined) => !!street && /,\s*\d/.test(street);

const complexes: { id: string; name: string; developer: string | null; street: string | null; status: string; floors: string | null; note: string | null; microdistrictId: string; lat: number; lng: number }[] = [];
const buildings: BuildingRow[] = [];
const usedOsm = new Set<number>();

for (const c of seed.residential_complexes) {
  const geo = complexGeo[c.id];
  if (!geo || !microById.has(c.microdistrict)) continue;
  const home = districtOf(geo.lat, geo.lng);
  const microId =
    home && home !== microById.get(c.microdistrict)!.districtId
      ? (nearestMicro(geo.lat, geo.lng, home)?.id ?? c.microdistrict)
      : c.microdistrict;
  const inside = [...(complexOsm[c.id] ?? [])].sort((a, b) => a.osmId - b.osmId);
  const rows: Omit<BuildingRow, "id">[] = [];
  if (geo.polygons && inside.length) {
    for (const b of inside) {
      usedOsm.add(b.osmId);
      rows.push({
        address: b.street && b.housenumber ? `${b.street}, ${b.housenumber}` : `ЖК «${c.name}», здание ${rows.length + 1}`,
        lat: b.lat,
        lng: b.lng,
        floors: b.floors ?? singleFloors(c.floors),
        yearBuilt: b.yearBuilt,
        wallMaterial: b.wallMaterial ?? null,
        apartments: b.apartments,
        complexId: c.id,
        microdistrictId: microId,
      });
    }
  } else if (hasNumber(c.street)) {
    const [street, number] = c.street!.split(/,\s*/);
    const p = addressPoints.find((a) => norm(a[1]) === norm(street) && norm(a[2]) === norm(number));
    rows.push({
      address: `${street}, ${number}`,
      lat: p ? p[3] : geo.lat,
      lng: p ? p[4] : geo.lng,
      floors: p?.[5] ?? singleFloors(c.floors),
      yearBuilt: null,
      wallMaterial: null,
      apartments: null,
      complexId: c.id,
      microdistrictId: microId,
    });
  } else continue;
  complexes.push({
    id: c.id,
    name: c.name,
    developer: c.developer ?? null,
    street: c.street ?? null,
    status: c.status,
    floors: c.floors ?? null,
    note: c.note ?? null,
    microdistrictId: microId,
    lat: geo.lat,
    lng: geo.lng,
  });
  rows.forEach((r, i) => buildings.push({ id: `${c.id}-${i + 1}`, ...r }));
}

const osmDistrict = new Map(osmBuildings.map((b) => [b.osmId, districtOf(b.lat, b.lng)]));
for (const m of microdistricts) {
  const [lat, lng] = m.center;
  const k = Math.cos((lat * Math.PI) / 180);
  const dist = (b: OsmBuilding) => (b.lat - lat) ** 2 + ((b.lng - lng) * k) ** 2;
  const nearest = osmBuildings
    .filter((b) => !usedOsm.has(b.osmId) && osmDistrict.get(b.osmId) === m.districtId && b.street && b.housenumber)
    .sort((a, b) => dist(a) - dist(b) || a.osmId - b.osmId)
    .slice(0, BUILDINGS_PER_MICRODISTRICT);
  for (const b of nearest) {
    usedOsm.add(b.osmId);
    buildings.push({
      id: `osm-${b.osmId}`,
      address: `${b.street}, ${b.housenumber}`,
      lat: b.lat,
      lng: b.lng,
      floors: b.floors,
      yearBuilt: b.yearBuilt,
      wallMaterial: b.wallMaterial ?? null,
      apartments: b.apartments,
      complexId: null,
      microdistrictId: m.id,
    });
  }
}

type WorkSpot = HouseSpot & { row?: BuildingRow; osm?: OsmBuilding };
const workSpots: WorkSpot[] = [
  ...buildings.map((row) => ({ ...splitAddress(row.address), lat: row.lat, lng: row.lng, row })),
  ...osmBuildings
    .filter((b) => b.street && b.housenumber && !usedOsm.has(b.osmId))
    .map((osm) => ({ street: osm.street!, number: osm.housenumber!, lat: osm.lat, lng: osm.lng, osm })),
  ...addressPoints.map(([osmId, street, housenumber, lat, lng, floors]) => ({
    street,
    number: housenumber,
    lat,
    lng,
    osm: { osmId, street, housenumber, lat, lng, floors, yearBuilt: null, apartments: null },
  })),
];
const workRow = (s: WorkSpot): BuildingRow | null => {
  if (s.row) return s.row;
  const h = s.osm!;
  const districtId = districtOf(h.lat, h.lng);
  const m = districtId && nearestMicro(h.lat, h.lng, districtId);
  if (!m) return null;
  s.row = {
    id: `osm-${h.osmId}`,
    address: `${h.street}, ${h.housenumber}`,
    lat: h.lat,
    lng: h.lng,
    floors: h.floors,
    yearBuilt: h.yearBuilt,
    wallMaterial: h.wallMaterial ?? null,
    apartments: h.apartments,
    complexId: null,
    microdistrictId: m.id,
  };
  buildings.push(s.row);
  return s.row;
};

const works = DEMO_DOCUMENTS.map((d) => {
  const kind = d.summary.kind as WorkKind;
  if (!WORK_KINDS.includes(kind)) throw new Error(`Unknown work kind ${d.summary.kind} in ${d.id}`);
  const ids = new Set(pickHouses(d.sourceText, kind, workSpots, [d.lat, d.lng]).houses.flatMap((s) => workRow(s)?.id ?? []));
  if (!ids.size) throw new Error(`Work ${d.id} affects no houses`);
  return {
    row: {
      id: d.id,
      title: d.summary.title,
      sourceText: d.sourceText,
      plainSummary: d.summary.plainSummary,
      kind,
      startDate: new Date(`${d.startDate}T12:00:00+10:00`),
      endDate: d.endDate ? new Date(`${d.endDate}T12:00:00+10:00`) : null,
      lat: d.lat,
      lng: d.lng,
    },
    buildingIds: [...ids].sort(),
  };
});

const DEMO_COMPANY = { id: "uk-demo", name: "Демо-УК «Пример»", ogrn: null, isDemo: true };
const managementCompanies = [
  ...Object.entries(gisHouses().companies).map(([ogrn, name]) => ({ id: companyId(ogrn), name, ogrn, isDemo: false })),
  DEMO_COMPANY,
];
const withRegistry = <T extends { address: string }>(b: T) => {
  const f = gisHouseFacts(b.address);
  return { ...b, managementCompanyId: f?.managementCompanyId ?? null, condition: f?.condition ?? null, areaM2: f?.areaM2 ?? null };
};

const microRows = microdistricts.map((m) => {
  const own = buildings.filter((b) => b.microdistrictId === m.id);
  const mean = (f: (b: BuildingRow) => number) => r6(own.reduce((s, b) => s + f(b), 0) / own.length);
  return {
    id: m.id,
    name: m.name,
    districtId: m.districtId,
    lat: own.length ? mean((b) => b.lat) : m.center[0],
    lng: own.length ? mean((b) => b.lng) : m.center[1],
  };
});

type Template = { title: string; description: string; authorityId: string; severity: [Severity, Severity] };
const TEMPLATES: Record<IssueCategory, Template[]> = {
  road: [
    { title: "Яма на дороге у дома", description: "На проезде возле дома глубокая яма, машины объезжают её по тротуару.", authorityId: "city_admin", severity: [2, 3] },
    { title: "Разбит асфальт во дворе", description: "Асфальт на дворовом проезде разрушен, после дождя там лужи и грязь.", authorityId: "city_admin", severity: [1, 2] },
    { title: "Провал асфальта на дороге", description: "На дороге у дома просел асфальт, яма растёт с каждой неделей.", authorityId: "city_admin", severity: [2, 3] },
  ],
  lighting: [
    { title: "Не горят фонари у дома", description: "Уличные фонари вдоль дома не включаются уже несколько вечеров, идти домой темно.", authorityId: "city_admin", severity: [2, 3] },
    { title: "Тёмный участок у остановки", description: "Фонарь у остановки рядом с домом не работает, вечером там ничего не видно.", authorityId: "city_admin", severity: [2, 2] },
    { title: "Не горит свет в подъезде", description: "На лестнице в подъезде перегорели лампы на нескольких этажах.", authorityId: "uk", severity: [1, 2] },
  ],
  entrance: [
    { title: "Грязно в подъезде", description: "В подъезде давно не мыли полы, на лестнице мусор.", authorityId: "uk", severity: [1, 2] },
    { title: "Не закрывается дверь подъезда", description: "Входная дверь подъезда не захлопывается, доводчик сломан.", authorityId: "uk", severity: [1, 2] },
  ],
  flooding: [
    { title: "Двор затапливает после дождя", description: "После каждого сильного дождя во дворе стоит вода по щиколотку, к подъездам не пройти.", authorityId: "city_admin", severity: [2, 3] },
    { title: "Забита ливнёвка", description: "Решётка ливнёвки у дома забита мусором, вода уходит на дорогу и тротуар.", authorityId: "city_admin", severity: [2, 3] },
    { title: "Вода стоит у подъезда", description: "У входа в подъезд после дождя образуется большая лужа, вода заливает ступени.", authorityId: "city_admin", severity: [2, 2] },
  ],
  garbage: [
    { title: "Переполнены мусорные баки", description: "Баки на контейнерной площадке переполнены, мусор лежит рядом на земле.", authorityId: "uk", severity: [2, 2] },
    { title: "Мусор не вывозят несколько дней", description: "Мусор с площадки у дома не вывозят уже несколько дней, появился запах.", authorityId: "uk", severity: [2, 3] },
    { title: "Свалка у контейнерной площадки", description: "Возле площадки сложили старую мебель и строительный мусор, его никто не убирает.", authorityId: "uk", severity: [1, 2] },
  ],
  elevator: [
    { title: "Не работает лифт", description: "Лифт в подъезде стоит уже несколько дней, пожилым соседям трудно подниматься.", authorityId: "uk", severity: [2, 3] },
    { title: "Лифт застревает", description: "Лифт периодически останавливается между этажами.", authorityId: "uk", severity: [2, 3] },
  ],
  roof: [
    { title: "Протекает крыша", description: "Во время дождя на верхнем этаже течёт с потолка.", authorityId: "uk", severity: [2, 3] },
  ],
  yard: [
    { title: "Сломана детская площадка", description: "На детской площадке во дворе сломаны качели, торчат острые края.", authorityId: "uk", severity: [1, 2] },
    { title: "Во дворе не убирают", description: "Двор давно не убирали, вдоль дорожек мусор и листья.", authorityId: "uk", severity: [1, 1] },
  ],
  water: [
    { title: "Ржавая вода из крана", description: "Из крана холодной воды идёт мутная вода с ржавым оттенком.", authorityId: "rpn", severity: [2, 3] },
  ],
  noise: [
    { title: "Шумная стройка по ночам", description: "На соседней стройке работает техника поздно вечером и ночью.", authorityId: "rpn", severity: [1, 2] },
  ],
  other: [
    { title: "Брошенная машина во дворе", description: "Во дворе давно стоит разбитая машина без номеров, занимает место.", authorityId: "pos", severity: [1, 1] },
    { title: "Нужна скамейка у подъезда", description: "У подъезда нет ни одной скамейки, пожилым соседям негде отдохнуть.", authorityId: "pos", severity: [1, 1] },
  ],
};
const BACKGROUND: IssueCategory[] = [
  "road", "road", "lighting", "entrance", "entrance", "flooding", "garbage", "garbage", "elevator", "elevator",
  "roof", "yard", "yard", "water", "noise", "other",
];
const HOTSPOTS: { microdistrictId: string; category: IssueCategory; count: number }[] = [
  { microdistrictId: "vtoraya-rechka", category: "flooding", count: 12 },
  { microdistrictId: "neybuta", category: "road", count: 12 },
  { microdistrictId: "churkin", category: "lighting", count: 12 },
  { microdistrictId: "patrokl", category: "garbage", count: 12 },
];
const BACKGROUND_COUNT = 53;
const STATUS_WEIGHTS: IssueStatus[] = ["new", "new", "new", "sent", "sent", "in_progress", "in_progress", "resolved", "resolved", "resolved"];

const authorityName = new Map(seed.authorities.map((a) => [a.id, a.name]));
const appeal = (t: Template, address: string) =>
  `Прошу принять меры по адресу: г. Владивосток, ${address}.\n` +
  `${t.description}\n` +
  `Прошу провести проверку, устранить нарушение и сообщить о принятых мерах и сроках их выполнения.\n` +
  `Обращение направлено в: ${authorityName.get(t.authorityId)}.`;

const byId = new Map(buildings.map((b) => [b.id, b]));
const issueRows: {
  id: string; buildingId: string; lat: number; lng: number; category: IssueCategory; title: string; description: string;
  authorityId: string; appealText: string; status: IssueStatus; severity: Severity; supports: number; createdAt: Date;
  isExample: boolean;
}[] = [];
function addIssue(b: BuildingRow, category: IssueCategory, opts: { template?: Template; status?: IssueStatus; daysAgo?: number; hot?: boolean } = {}) {
  const t = opts.template ?? pick(TEMPLATES[category]);
  const status = opts.status ?? pick(STATUS_WEIGHTS);
  const daysAgo = opts.daysAgo ?? rnd() * 120;
  issueRows.push({
    id: `iss-${String(issueRows.length + 1).padStart(3, "0")}`,
    buildingId: b.id,
    lat: r6(b.lat + (rnd() - 0.5) * 0.0003),
    lng: r6(b.lng + (rnd() - 0.5) * 0.0003),
    category,
    title: t.title,
    description: t.description,
    authorityId: t.authorityId,
    appealText: appeal(t, b.address),
    status,
    severity: int(t.severity[0], t.severity[1]) as Severity,
    supports: opts.hot ? int(5, 45) : int(0, 15),
    createdAt: new Date(NOW - Math.round(daysAgo * DAY)),
    isExample: true,
  });
}

const demo = byId.get(DEMO_BUILDING_ID);
if (!demo) throw new Error(`Demo building ${DEMO_BUILDING_ID} was not seeded`);
addIssue(demo, "road", { template: TEMPLATES.road[0], status: "in_progress", daysAgo: 9 });
addIssue(demo, "elevator", { template: TEMPLATES.elevator[0], status: "sent", daysAgo: 21 });
addIssue(demo, "garbage", { template: TEMPLATES.garbage[0], status: "new", daysAgo: 3 });
addIssue(demo, "lighting", { template: TEMPLATES.lighting[2], status: "resolved", daysAgo: 64 });

const pool = buildings.filter((b) => b.id !== DEMO_BUILDING_ID);
for (const h of HOTSPOTS) {
  const local = pool.filter((b) => b.microdistrictId === h.microdistrictId);
  if (!local.length) throw new Error(`Hotspot ${h.microdistrictId} has no buildings`);
  for (let i = 0; i < h.count; i++) addIssue(local[Math.floor(rnd() ** 2 * local.length)], h.category, { hot: true });
}
for (let i = 0; i < BACKGROUND_COUNT; i++) addIssue(pick(pool), pick(BACKGROUND));

const allImpacts = works.flatMap((w) => w.buildingIds.map((buildingId) => ({ workId: w.row.id, buildingId })));
const workRows = (impacts = allImpacts) => [
  prisma.cityWork.createMany({ data: works.map((w) => w.row) }),
  prisma.cityWorkImpact.createMany({ data: impacts }),
];

async function updateWorks() {
  const existing = await prisma.building.findMany({ select: { id: true, address: true } });
  const have = new Set(existing.map((b) => b.id));
  const byAddress = new Map(existing.map((b) => [norm(b.address), b.id]));
  const rows = new Map(buildings.map((b) => [b.id, b]));
  const resolve = (id: string) => (have.has(id) ? id : (byAddress.get(norm(rows.get(id)!.address)) ?? id));
  const impacts = [...new Map(allImpacts.map((i) => ({ ...i, buildingId: resolve(i.buildingId) })).map((i) => [`${i.workId} ${i.buildingId}`, i])).values()];
  const added = [...new Set(impacts.map((i) => i.buildingId))].filter((id) => !have.has(id)).map((id) => withRegistry(rows.get(id)!));
  await prisma.$transaction([
    prisma.building.createMany({ data: added }),
    prisma.cityWorkImpact.deleteMany({ where: { work: { sourceUrl: null } } }),
    prisma.cityWork.deleteMany({ where: { sourceUrl: null } }),
    ...workRows(impacts),
  ]);
  console.log(`works ${works.length}, houses ${impacts.length}, new houses ${added.length}`);
}

async function updateHouses() {
  const houses = await prisma.building.findMany({ select: { id: true, address: true } });
  const old = { managementCompanyId: { startsWith: "uk-demo-" } };
  await prisma.$transaction([
    ...managementCompanies.map((c) => prisma.managementCompany.upsert({ where: { id: c.id }, create: c, update: c })),
    ...houses.map((h) => {
      const { managementCompanyId, condition, areaM2 } = withRegistry(h);
      return prisma.building.update({ where: { id: h.id }, data: { managementCompanyId, condition, areaM2 } });
    }),
    prisma.user.updateMany({ where: old, data: { managementCompanyId: DEMO_COMPANY.id } }),
    prisma.issueReply.updateMany({ where: old, data: { managementCompanyId: DEMO_COMPANY.id } }),
    prisma.managementCompany.deleteMany({ where: { id: { startsWith: "uk-demo-" } } }),
    prisma.issue.updateMany({ where: { id: { startsWith: "iss-" } }, data: { isExample: true } }),
  ]);
  const linked = houses.filter((h) => gisHouseFacts(h.address)?.managementCompanyId).length;
  console.log(`registry ${gisHouses().date}: ${managementCompanies.length - 1} companies, ${linked} of ${houses.length} houses linked`);
}

async function main() {
  await prisma.$transaction([
    prisma.cityWorkImpact.deleteMany(),
    prisma.cityWork.deleteMany(),
    prisma.bill.deleteMany(),
    prisma.issue.deleteMany(),
    prisma.building.deleteMany(),
    prisma.managementCompany.deleteMany(),
    prisma.complex.deleteMany(),
    prisma.microdistrict.deleteMany(),
    prisma.district.deleteMany(),
    prisma.authority.deleteMany(),
  ]);
  await prisma.$transaction([
    prisma.district.createMany({
      data: seed.districts.map((d) => ({ id: d.id, name: d.name, population: d.population, populationYear: d.population_year, color: d.color })),
    }),
    prisma.authority.createMany({
      data: seed.authorities.map((a) => ({ id: a.id, name: a.name, handles: JSON.stringify(a.handles), contact: null })),
    }),
    prisma.microdistrict.createMany({ data: microRows }),
    prisma.complex.createMany({ data: complexes }),
    prisma.managementCompany.createMany({ data: managementCompanies }),
    prisma.building.createMany({ data: buildings.map(withRegistry) }),
    prisma.issue.createMany({ data: issueRows }),
    prisma.bill.createMany({
      data: DEMO_BILLS.map((b) => ({ id: b.id, buildingId: b.buildingId, period: b.period, items: JSON.stringify(b.items), total: b.total })),
    }),
    ...workRows(),
  ]);

  const demoIssues = issueRows.filter((i) => i.buildingId === DEMO_BUILDING_ID);
  console.log(
    [
      `districts ${seed.districts.length}, microdistricts ${microRows.length}, complexes ${complexes.length}`,
      `buildings ${buildings.length}, management companies ${managementCompanies.length}, authorities ${seed.authorities.length}`,
      `issues ${issueRows.length}, bills ${DEMO_BILLS.length}, works ${works.length}`,
      `impacts: ${works.map((w) => `${w.row.id}=${w.buildingIds.length}`).join(", ")}`,
      `${DEMO_BUILDING_ID} (${demo!.address}): ${demoIssues.filter((i) => i.status !== "resolved").length} open, ${demoIssues.filter((i) => i.status === "resolved").length} resolved`,
    ].join("\n"),
  );
}

(process.argv.includes("--works") ? updateWorks() : process.argv.includes("--houses") ? updateHouses() : main())
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
