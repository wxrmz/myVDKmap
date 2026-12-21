import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { apiError, serverError } from "@/lib/ai/http";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rateLimit";

const NOT_SIGNED_IN = "Войдите в кабинет";
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;
const CODE_MINUTES = 10;

export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return apiError(401, NOT_SIGNED_IN);
    return NextResponse.json({ linked: (await prisma.telegramChat.count({ where: { userId: user.id } })) > 0 });
  } catch (e) {
    return serverError(e);
  }
}

export async function POST(req: Request) {
  try {
    const limited = rateLimit(req, "telegram-link", 10, 10);
    if (limited) return limited;
    const user = await currentUser();
    if (!user) return apiError(401, NOT_SIGNED_IN);
    const code = Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
    await prisma.user.update({
      where: { id: user.id },
      data: { telegramLinkCode: code, telegramLinkExpires: new Date(Date.now() + CODE_MINUTES * 60_000) },
    });
    return NextResponse.json({ code, minutes: CODE_MINUTES });
  } catch (e) {
    return serverError(e);
  }
}

export async function DELETE() {
  try {
    const user = await currentUser();
    if (!user) return apiError(401, NOT_SIGNED_IN);
    await prisma.telegramChat.updateMany({ where: { userId: user.id }, data: { userId: null } });
    return NextResponse.json({ linked: false });
  } catch (e) {
    return serverError(e);
  }
}
