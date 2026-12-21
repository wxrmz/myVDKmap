import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, parseBody, serverError } from "@/lib/ai/http";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { houseExists, noHouse, writer } from "../house";

type Ctx = { params: Promise<{ id: string }> };
const ContactInput = z.object({
  label: z.string({ error: "Напишите, чей это контакт" }).trim().min(1, "Напишите, чей это контакт").max(60, "Название — не длиннее 60 символов"),
  value: z.string({ error: "Укажите телефон или ссылку" }).trim().min(1, "Укажите телефон или ссылку").max(120, "Контакт — не длиннее 120 символов"),
});

export async function GET(_req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    if (!(await houseExists(id))) return noHouse();
    const user = await currentUser();
    const rows = await prisma.houseContact.findMany({
      where: { buildingId: id },
      orderBy: { createdAt: "asc" },
      include: { confirms: { select: { userId: true } } },
    });
    const contacts = rows
      .map((c) => ({
        id: c.id,
        label: c.label,
        value: c.value,
        confirms: c.confirms.length,
        confirmedByMe: c.confirms.some((x) => x.userId === user?.id),
        mine: c.userId === user?.id,
      }))
      .sort((a, b) => b.confirms - a.confirms);
    return NextResponse.json({ contacts });
  } catch (e) {
    return serverError(e);
  }
}

export async function POST(req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const user = await writer(req, id);
    if (user instanceof NextResponse) return user;
    const body = await parseBody(req, ContactInput);
    if (body instanceof NextResponse) return body;
    const c = await prisma.houseContact.create({ data: { buildingId: id, userId: user.id, ...body } });
    return NextResponse.json({ contact: { id: c.id, label: c.label, value: c.value, confirms: 0, confirmedByMe: false, mine: true } });
  } catch (e) {
    return serverError(e);
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const user = await writer(req, id);
    if (user instanceof NextResponse) return user;
    const contactId = new URL(req.url).searchParams.get("contact") ?? "";
    const { count } = await prisma.houseContact.deleteMany({ where: { id: contactId, buildingId: id, userId: user.id } });
    if (!count) return apiError(404, "Контакт не найден");
    return NextResponse.json({ ok: true });
  } catch (e) {
    return serverError(e);
  }
}
