import { DEFAULT_SETTINGS, readRaw } from "@/lib/cabinet";
import { prisma } from "@/lib/db";
import { plural } from "@/lib/health";
import { houseHref, issueHref } from "@/lib/nav";
import { esc, sendMessage } from "@/lib/telegram";
import { ISSUE_CATEGORY_LABELS, WORK_KIND_LABELS, type IssueCategory, type WorkKind } from "@/lib/types";
import { vlDay } from "@/lib/utils";
import { periodLabel } from "@/lib/worksFeed";

const DAY = 86_400_000;
const SOON_DAYS = 2;
const MORNING_HOUR = 8;
const NIGHT_HOUR = 22;
const ISSUE_WINDOW = 12 * 3_600_000;
const KEEP_LOG = 90 * DAY;
const MAX_TEXT = 3800;
const OUTAGE = "utility_outage";

interface Work {
  id: string;
  title: string;
  kind: string;
  plainSummary: string;
  startDate: Date;
  endDate: Date | null;
}
interface ChatHouse {
  id: string;
  address: string;
  bot: boolean;
  works: boolean;
  issues: boolean;
}
interface DigestHouse {
  id: string;
  address: string;
  current: Work[];
  soon: Work[];
  open: number;
}

const siteUrl = () => (process.env.SITE_URL ?? "").replace(/\/+$/, "");
const link = (site: string, path: string, label: string) => (site ? [`<a href="${esc(site + path)}">${label}</a>`] : []);

const daysFrom = (now: Date, t: Date) => Math.round((Date.parse(vlDay(t)) - Date.parse(vlDay(now))) / DAY);
const outagesFirst = (a: Work, b: Work) => Number(b.kind === OUTAGE) - Number(a.kind === OUTAGE);

export const isStarting = (w: Work, now: Date) => daysFrom(now, w.startDate) >= 0 && daysFrom(now, w.startDate) <= SOON_DAYS;

export function worksToday(works: Work[], now: Date) {
  const sorted = [...works].sort(outagesFirst);
  return {
    current: sorted.filter((w) => daysFrom(now, w.startDate) <= 0 && (!w.endDate || daysFrom(now, w.endDate) >= 0)),
    soon: sorted.filter((w) => daysFrom(now, w.startDate) > 0 && daysFrom(now, w.startDate) <= SOON_DAYS),
  };
}

const vlHour = (now: Date) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Vladivostok", hour: "numeric", hourCycle: "h23" }).format(now));
export const isMorning = (now: Date) => vlHour(now) >= MORNING_HOUR;
export const isAwake = (now: Date) => isMorning(now) && vlHour(now) < NIGHT_HOUR;

export function workMessage(w: Work, houses: { id: string; address: string }[], now: Date, site: string) {
  const when = ["Сегодня", "Завтра", "Послезавтра"][daysFrom(now, w.startDate)] ?? "Скоро";
  const what = w.kind === "other" ? "работы" : (WORK_KIND_LABELS[w.kind as WorkKind] ?? "Работы").toLowerCase();
  const where = houses.length === 1 ? `у дома ${esc(houses[0].address)}` : `у ваших домов: ${houses.map((h) => esc(h.address)).join(", ")}`;
  return [
    `<b>${when} — ${what} ${where}</b>`,
    `${esc(w.title)} (${periodLabel(w.startDate, w.endDate)})`,
    esc(w.plainSummary),
    ...link(site, houseHref(houses[0].id), "Подробнее на сайте"),
  ].join("\n");
}

export function issueMessage(i: { id: string; title: string; category: string; kind: string }, address: string, site: string) {
  const category = ISSUE_CATEGORY_LABELS[i.category as IssueCategory];
  return [
    `<b>${i.kind === "accident" ? "Авария" : "Новая проблема"} у дома ${esc(address)}</b>`,
    category ? `${category}: ${esc(i.title)}` : esc(i.title),
    ...link(site, issueHref(i.id), "Открыть на сайте"),
  ].join("\n");
}

export const meterMessage = (day: number) =>
  `Сегодня ${day}-е — не забудьте передать показания счётчиков, если ещё не передали. Записать их можно в кабинете на сайте, в разделе «Счётчики».`;

export function digestMessage(houses: DigestHouse[], site: string, morning: boolean): string | null {
  const blocks = houses
    .filter((h) => h.current.length || h.soon.length || h.open)
    .map((h) =>
      [
        `<b>${esc(h.address)}</b>`,
        ...h.current.map((w) => `${w.kind === OUTAGE ? "Отключение" : "Идёт"}: ${esc(w.title)}, ${periodLabel(w.startDate, w.endDate)}`),
        ...h.soon.map((w) => `${w.kind === OUTAGE ? "Скоро отключение" : "Скоро"}: ${esc(w.title)}, ${periodLabel(w.startDate, w.endDate)}`),
        ...(h.open ? [`Открытых проблем: ${h.open}`] : []),
        ...link(site, houseHref(h.id), "Паспорт дома"),
      ].join("\n"),
    );
  if (!blocks.length) return null;
  let text = `<b>${morning ? "Доброе утро! " : ""}Что у ваших домов сегодня</b>`;
  let shown = 0;
  for (const b of blocks) {
    if (text.length + b.length > MAX_TEXT) break;
    text += `\n\n${b}`;
    shown++;
  }
  const rest = blocks.length - shown;
  return rest ? `${text}\n\nИ ещё ${rest} ${plural(rest, ["дом", "дома", "домов"])} — подробнее на сайте.` : text;
}

async function loadChats(chatId?: string) {
  const rows = await prisma.telegramChat.findMany({
    where: chatId ? { chatId } : {},
    select: {
      chatId: true,
      userId: true,
      subscriptions: { select: { buildingId: true }, orderBy: [{ createdAt: "asc" }, { buildingId: "asc" }] },
      user: { select: { cabinet: { select: { json: true } } } },
    },
  });
  const chats = rows.map((r) => {
    const houses = new Map<string, Omit<ChatHouse, "address">>(r.subscriptions.map((s) => [s.buildingId, { id: s.buildingId, bot: true, works: true, issues: true }]));
    let meterDay: number | null = null;
    const cabinet = r.user && readRaw(r.user.cabinet?.json ?? null);
    if (cabinet && (!cabinet.settings || cabinet.settings.notify.telegram)) {
      const { notify, meterDay: day } = cabinet.settings ?? DEFAULT_SETTINGS;
      meterDay = day;
      for (const id of cabinet.subscriptions) if (!houses.has(id)) houses.set(id, { id, bot: false, works: notify.works, issues: notify.issues });
    }
    return { chatId: r.chatId, userId: r.userId, meterDay, houses: [...houses.values()] };
  });
  const ids = [...new Set(chats.flatMap((c) => c.houses.map((h) => h.id)))];
  const address = new Map((await prisma.building.findMany({ where: { id: { in: ids } }, select: { id: true, address: true } })).map((b) => [b.id, b.address]));
  return chats.map((c) => ({ ...c, houses: c.houses.flatMap((h): ChatHouse[] => (address.has(h.id) ? [{ ...h, address: address.get(h.id)! }] : [])) }));
}

async function worksByHouse(ids: string[], now: Date) {
  const rows = await prisma.cityWorkImpact.findMany({
    where: {
      buildingId: { in: ids },
      work: { startDate: { lte: new Date(now.getTime() + (SOON_DAYS + 1) * DAY) }, OR: [{ endDate: null }, { endDate: { gte: new Date(now.getTime() - DAY) } }] },
    },
    select: { buildingId: true, work: { select: { id: true, title: true, kind: true, plainSummary: true, startDate: true, endDate: true } } },
  });
  const out = new Map<string, Work[]>();
  for (const r of rows) out.set(r.buildingId, [...(out.get(r.buildingId) ?? []), r.work]);
  return out;
}

async function openByHouse(ids: string[]) {
  const rows = await prisma.issue.groupBy({
    by: ["buildingId"],
    where: { buildingId: { in: ids }, status: { not: "resolved" }, duplicateOfId: null, isExample: false },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.buildingId!, r._count._all]));
}

const digestHouses = (houses: ChatHouse[], works: Map<string, Work[]>, open: Map<string, number>, now: Date): DigestHouse[] =>
  houses.map((h) => ({
    id: h.id,
    address: h.address,
    ...(h.works ? worksToday(works.get(h.id) ?? [], now) : { current: [], soon: [] }),
    open: h.issues ? (open.get(h.id) ?? 0) : 0,
  }));

async function once(key: string, chatId: string, html: string) {
  if (await prisma.notificationLog.findUnique({ where: { key } })) return false;
  if (!(await sendMessage(chatId, html))) return false;
  await prisma.notificationLog.create({ data: { key } });
  return true;
}

export async function chatHouses(chatId: string) {
  return (await loadChats(chatId))[0]?.houses ?? [];
}

export async function todayMessage(chatId: string, now: Date) {
  const houses = await chatHouses(chatId);
  if (!houses.length) return "Вы пока не подписаны ни на один дом. Напишите /дом и адрес, например: /дом Нейбута 17";
  const ids = houses.map((h) => h.id);
  const [works, open] = await Promise.all([worksByHouse(ids, now), openByHouse(ids)]);
  return digestMessage(digestHouses(houses, works, open, now), siteUrl(), false) ?? "У ваших домов сегодня спокойно: ни работ рядом, ни открытых проблем.";
}

export async function runNotifications(now: Date) {
  const site = siteUrl();
  const today = vlDay(now);
  if (!isAwake(now)) return { works: 0, issues: 0, meters: 0, digests: 0 };
  const chats = await loadChats();
  const ids = [...new Set(chats.flatMap((c) => c.houses.map((h) => h.id)))];
  const [works, open, fresh] = await Promise.all([
    worksByHouse(ids, now),
    openByHouse(ids),
    prisma.issue.findMany({
      where: { buildingId: { in: ids }, duplicateOfId: null, isExample: false, createdAt: { gt: new Date(now.getTime() - ISSUE_WINDOW), lte: now } },
      select: { id: true, title: true, category: true, kind: true, buildingId: true, authorId: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const sent = { works: 0, issues: 0, meters: 0, digests: 0 };

  for (const chat of chats) {
    const starting = new Map<string, { work: Work; houses: ChatHouse[] }>();
    for (const h of chat.houses.filter((x) => x.works)) {
      for (const w of works.get(h.id) ?? []) {
        if (!isStarting(w, now)) continue;
        const entry = starting.get(w.id) ?? { work: w, houses: [] };
        entry.houses.push(h);
        starting.set(w.id, entry);
      }
    }
    for (const { work, houses } of [...starting.values()].sort((a, b) => outagesFirst(a.work, b.work))) {
      if (await once(`work:${work.id}:${chat.chatId}`, chat.chatId, workMessage(work, houses, now, site))) sent.works++;
    }

    for (const i of fresh) {
      const house = chat.houses.find((h) => h.issues && h.id === i.buildingId);
      if (!house || (chat.userId && i.authorId === chat.userId)) continue;
      if (await once(`issue:${i.id}:${chat.chatId}`, chat.chatId, issueMessage(i, house.address, site))) sent.issues++;
    }

    if (chat.meterDay === Number(today.slice(8)) && (await once(`meter:${today}:${chat.chatId}`, chat.chatId, meterMessage(chat.meterDay)))) sent.meters++;
    const digest = digestMessage(digestHouses(chat.houses, works, open, now), site, true);
    if (digest && (await once(`digest:${today}:${chat.chatId}`, chat.chatId, digest))) sent.digests++;
  }

  await prisma.notificationLog.deleteMany({ where: { sentAt: { lt: new Date(now.getTime() - KEEP_LOG) } } });
  return sent;
}
