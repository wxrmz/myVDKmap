import { NextResponse } from "next/server";
import { z } from "zod";
import { parseBody, serverError } from "@/lib/ai/http";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { houseExists, noHouse, writer } from "../house";

type Ctx = { params: Promise<{ id: string }> };
const option = z.string({ error: "Заполните вариант" }).trim().min(1, "Заполните вариант").max(80, "Вариант — не длиннее 80 символов");
const PollInput = z.object({
  question: z.string({ error: "Напишите вопрос" }).trim().min(1, "Напишите вопрос").max(200, "Вопрос — не длиннее 200 символов"),
  options: z.array(option, { error: "Добавьте варианты ответа" }).min(2, "Нужно хотя бы 2 варианта").max(6, "Не больше 6 вариантов"),
});

export async function GET(_req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    if (!(await houseExists(id))) return noHouse();
    const user = await currentUser();
    const rows = await prisma.housePoll.findMany({
      where: { buildingId: id },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { votes: { select: { userId: true, option: true } } },
    });
    const polls = rows.map((p) => {
      const options = JSON.parse(p.options) as string[];
      return {
        id: p.id,
        question: p.question,
        options,
        counts: options.map((_, i) => p.votes.filter((v) => v.option === i).length),
        total: p.votes.length,
        myVote: p.votes.find((v) => v.userId === user?.id)?.option ?? null,
        mine: p.userId === user?.id,
        createdAt: p.createdAt.toISOString(),
      };
    });
    return NextResponse.json({ polls });
  } catch (e) {
    return serverError(e);
  }
}

export async function POST(req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const user = await writer(req, id);
    if (user instanceof NextResponse) return user;
    const body = await parseBody(req, PollInput);
    if (body instanceof NextResponse) return body;
    const p = await prisma.housePoll.create({ data: { buildingId: id, userId: user.id, question: body.question, options: JSON.stringify(body.options) } });
    return NextResponse.json({ poll: { id: p.id } });
  } catch (e) {
    return serverError(e);
  }
}
