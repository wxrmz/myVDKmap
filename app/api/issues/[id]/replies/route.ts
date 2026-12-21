import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, parseBody, serverError } from "@/lib/ai/http";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rateLimit";
import type { IssueStatus } from "@/lib/types";
import { canAnswer, dueAtFromDay, type IssueRepliesDTO } from "@/lib/ukAccess";

const ReplyInput = z.object({
  text: z.string({ error: "Напишите ответ" }).trim().min(1, "Напишите ответ").max(2000, "Ответ — не длиннее 2000 символов"),
  status: z.enum(["in_progress", "resolved"], { error: "Статус: «В работе» или «Решена»" }).optional(),
  dueAt: z.iso.date("Проверьте дату").nullable().optional(),
});

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const issue = await prisma.issue.findUnique({
      where: { id },
      select: {
        status: true,
        dueAt: true,
        replies: {
          select: { id: true, text: true, status: true, createdAt: true, managementCompany: { select: { name: true } } },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    if (!issue) return apiError(404, "Жалоба не найдена");
    const body: IssueRepliesDTO = {
      status: issue.status as IssueStatus,
      dueAt: issue.dueAt?.toISOString() ?? null,
      replies: issue.replies.map((r) => ({
        id: r.id,
        text: r.text,
        status: r.status as IssueStatus | null,
        createdAt: r.createdAt.toISOString(),
        company: r.managementCompany?.name ?? null,
      })),
    };
    return NextResponse.json(body);
  } catch (e) {
    return serverError(e);
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await currentUser();
    if (!user) return apiError(401, "Войдите как управляющая компания");
    const limited = rateLimit(req, "issue-reply", 30, 10);
    if (limited) return limited;
    const body = await parseBody(req, ReplyInput);
    if (body instanceof NextResponse) return body;
    const { id } = await params;

    const [issue, company] = await Promise.all([
      prisma.issue.findUnique({ where: { id }, select: { isExample: true, building: { select: { managementCompanyId: true } } } }),
      user.managementCompanyId ? prisma.managementCompany.findUnique({ where: { id: user.managementCompanyId }, select: { isDemo: true } }) : null,
    ]);
    if (!issue) return apiError(404, "Жалоба не найдена");
    if (!canAnswer(user, company?.isDemo ?? false, { companyId: issue.building?.managementCompanyId, isExample: issue.isExample }))
      return apiError(403, issue.isExample ? "Пример может отвечать только демо-кабинет" : "Отвечать может только компания, которая обслуживает этот дом");

    await prisma.$transaction([
      prisma.issueReply.create({
        data: { issueId: id, userId: user.id, managementCompanyId: user.managementCompanyId, text: body.text, status: body.status ?? null },
      }),
      prisma.issue.update({
        where: { id },
        data: {
          ...(body.status && { status: body.status, statusBeforeVotes: null }),
          ...(body.dueAt !== undefined && { dueAt: body.dueAt === null ? null : dueAtFromDay(body.dueAt) }),
        },
      }),
    ]);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e) {
    return serverError(e);
  }
}
