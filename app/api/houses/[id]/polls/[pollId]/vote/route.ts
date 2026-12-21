import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, parseBody, serverError } from "@/lib/ai/http";
import { prisma } from "@/lib/db";
import { writer } from "../../../house";

const VoteInput = z.object({ option: z.number({ error: "Выберите вариант" }).int().min(0, "Выберите вариант") });

export async function POST(req: Request, { params }: { params: Promise<{ id: string; pollId: string }> }) {
  try {
    const { id, pollId } = await params;
    const user = await writer(req, id);
    if (user instanceof NextResponse) return user;
    const body = await parseBody(req, VoteInput);
    if (body instanceof NextResponse) return body;
    const poll = await prisma.housePoll.findFirst({ where: { id: pollId, buildingId: id }, select: { options: true } });
    if (!poll) return apiError(404, "Опрос не найден");
    if (body.option >= (JSON.parse(poll.options) as string[]).length) return apiError(400, "Такого варианта нет");
    await prisma.housePollVote.upsert({
      where: { pollId_userId: { pollId, userId: user.id } },
      create: { pollId, userId: user.id, option: body.option },
      update: { option: body.option },
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return serverError(e);
  }
}
