import { z } from "zod";
import { prisma } from "@/lib/db";
import { chatHouses, todayMessage } from "@/lib/notify";
import { ensureOsmBuilding, searchAll } from "@/lib/search";
import { esc, sendMessage } from "@/lib/telegram";
import { norm } from "@/lib/utils";

const MAX_SUBSCRIPTIONS = 10;
const EXAMPLE = "/дом Нейбута 17";
const NO_HOUSES = `Вы пока не подписаны ни на один дом. Напишите /дом и адрес, например: ${EXAMPLE}`;
const COMMANDS_HELP = [
  `/дом адрес — подписаться на дом, например: ${EXAMPLE}`,
  "/мои — на какие дома вы подписаны",
  "/отписаться номер — отписаться от дома из списка",
  "/сегодня — сводка по вашим домам прямо сейчас",
  "То же латиницей: /house, /my, /unsubscribe, /today",
].join("\n");
const HELP = [
  "Я пишу о ваших домах во Владивостоке: об отключениях и работах рядом, о новых проблемах у дома, а по утрам присылаю короткую сводку.",
  COMMANDS_HELP,
  "Дома из кабинета на сайте тоже могут приходить сюда: привяжите Telegram в настройках кабинета.",
].join("\n\n");

const Update = z.object({
  message: z.object({ chat: z.object({ id: z.number(), type: z.string() }), text: z.string().max(4096).optional() }).optional(),
});

const words = (s: string) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

async function linkChat(chatId: string, code: string) {
  const user = await prisma.user.findUnique({ where: { telegramLinkCode: code.toUpperCase() } });
  if (!user?.telegramLinkExpires || user.telegramLinkExpires < new Date()) {
    return "Код не подошёл или устарел. Получите новый в кабинете на сайте: «Настройки» → «Уведомления».";
  }
  await prisma.$transaction([
    prisma.telegramChat.updateMany({ where: { userId: user.id, NOT: { chatId } }, data: { userId: null } }),
    prisma.telegramChat.update({ where: { chatId }, data: { userId: user.id } }),
    prisma.user.update({ where: { id: user.id }, data: { telegramLinkCode: null, telegramLinkExpires: null } }),
  ]);
  return `Готово, Telegram привязан к кабинету «${esc(user.name)}». Дома, на которые вы подписаны на сайте, теперь пишут сюда.\n\n${COMMANDS_HELP}`;
}

async function subscribe(chatId: string, query: string) {
  if (!query) return `Напишите адрес после команды, например: ${EXAMPLE}`;
  const found = (await searchAll(query)).filter((r) => r.type === "building");
  if (!found.length) return `Не нашёл такой дом. Напишите улицу и номер, например: ${EXAMPLE}`;
  const typed = words(query);
  const exact = found.filter((r) => {
    const own = new Set(words(r.title));
    return typed.every((t) => own.has(t));
  });
  const hit = exact.length === 1 ? exact[0] : found.length === 1 ? found[0] : null;
  if (!hit) {
    const list = found.slice(0, 5).map((r) => `<code>/дом ${esc(r.title)}</code>`);
    const more = found.length > 5 ? [`…и ещё ${found.length - 5}`] : [];
    return ["Нашёл несколько домов, уточните адрес:", ...list, ...more].join("\n");
  }

  const buildingId = hit.id.startsWith("osm-") ? await ensureOsmBuilding(Number(hit.id.slice(4))) : hit.id;
  if (!buildingId) return "Этот дом пока не получается добавить: он за границами районов на карте.";
  const key = { chatId_buildingId: { chatId, buildingId } };
  if (await prisma.telegramSubscription.findUnique({ where: key })) return `Я уже слежу за домом ${esc(hit.title)}. Ваши дома — /мои`;
  if ((await prisma.telegramSubscription.count({ where: { chatId } })) >= MAX_SUBSCRIPTIONS) {
    return `В боте можно следить за ${MAX_SUBSCRIPTIONS} домами. Отпишитесь от какого-нибудь — /мои`;
  }
  await prisma.telegramSubscription.create({ data: { chatId, buildingId } });
  return `Готово, слежу за домом <b>${esc(hit.title)}</b>: напишу, когда рядом начнутся работы или отключения и когда у дома появится новая проблема. Ваши дома — /мои`;
}

async function list(chatId: string) {
  const houses = await chatHouses(chatId);
  if (!houses.length) return NO_HOUSES;
  const bot = houses.filter((h) => h.bot);
  const site = houses.filter((h) => !h.bot);
  return [
    ...(bot.length ? ["<b>Подписки в боте</b>", ...bot.map((h, i) => `${i + 1}. ${esc(h.address)}`), "Отписаться: /отписаться и номер"] : []),
    ...(bot.length && site.length ? [""] : []),
    ...(site.length ? ["<b>Из кабинета на сайте</b>", ...site.map((h) => `• ${esc(h.address)}`), "Их меняют в кабинете, в разделе «Мои дома»."] : []),
  ].join("\n");
}

async function unsubscribe(chatId: string, n: string) {
  const subs = await prisma.telegramSubscription.findMany({
    where: { chatId },
    orderBy: [{ createdAt: "asc" }, { buildingId: "asc" }],
    select: { buildingId: true, building: { select: { address: true } } },
  });
  const sub = /^\d+$/.test(n) ? subs[Number(n) - 1] : undefined;
  if (!sub) return subs.length ? "Напишите номер дома из списка /мои, например: /отписаться 1" : `В боте нет подписок. ${NO_HOUSES}`;
  await prisma.telegramSubscription.delete({ where: { chatId_buildingId: { chatId, buildingId: sub.buildingId } } });
  return `Больше не пишу о доме ${esc(sub.building.address)}.`;
}

const today = (chatId: string) => todayMessage(chatId, new Date());
const COMMANDS: Record<string, (chatId: string, arg: string) => Promise<string>> = {
  start: async (chatId, code) => (code ? linkChat(chatId, code) : HELP),
  дом: subscribe,
  house: subscribe,
  мои: list,
  my: list,
  отписаться: unsubscribe,
  unsubscribe,
  сегодня: today,
  today,
};

async function reply(chatId: string, text: string) {
  await prisma.telegramChat.upsert({ where: { chatId }, create: { chatId }, update: {} });
  const [, command = "", arg = ""] = /^\/([^\s@]+)(?:@\S+)?\s*([\s\S]*)$/u.exec(text) ?? [];
  const handler = COMMANDS[norm(command)];
  return handler ? handler(chatId, arg.trim()) : HELP;
}

export async function handleUpdate(update: unknown) {
  const message = Update.safeParse(update).data?.message;
  if (!message?.text || message.chat.type !== "private") return;
  const chatId = String(message.chat.id);
  await sendMessage(chatId, await reply(chatId, message.text.trim()));
}

export async function pollOnce(
  getUpdates: (offset: number) => Promise<{ update_id: number }[]>,
  handle: (update: unknown) => Promise<void>,
  offset: number,
) {
  for (const u of await getUpdates(offset)) {
    offset = Math.max(offset, u.update_id + 1);
    try {
      await handle(u);
    } catch (e) {
      console.error(e);
    }
  }
  return offset;
}
