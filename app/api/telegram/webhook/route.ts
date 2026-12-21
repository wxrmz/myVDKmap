import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { apiError } from "@/lib/ai/http";
import { handleUpdate } from "@/lib/telegramBot";

const sameSecret = (given: string, secret: string) => {
  const [a, b] = [Buffer.from(given), Buffer.from(secret)];
  return a.length === b.length && timingSafeEqual(a, b);
};

export async function POST(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || !process.env.TELEGRAM_BOT_TOKEN) return apiError(503, "Telegram-бот не настроен");
  if (!sameSecret(req.headers.get("x-telegram-bot-api-secret-token") ?? "", secret)) return apiError(401, "Неверный секретный токен");
  try {
    await handleUpdate(await req.json().catch(() => null));
  } catch (e) {
    console.error(e);
  }
  return NextResponse.json({ ok: true });
}
