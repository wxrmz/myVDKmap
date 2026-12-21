import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, parseBody, serverError } from "@/lib/ai/http";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { safePhoto } from "@/lib/photo";
import { rateLimit } from "@/lib/rateLimit";

const AfterPhotoInput = z.object({
  photo: z.string({ error: "Добавьте фото" }).transform((v, ctx) => {
    const ok = safePhoto(v);
    if (!ok) ctx.addIssue({ code: "custom", message: "Фото должно быть снимком: JPG, PNG, WebP или HEIC" });
    return ok ?? v;
  }),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const limited = rateLimit(req, "after-photo", 10, 60);
    if (limited) return limited;
    const user = await currentUser();
    if (!user) return apiError(401, "Войдите в кабинет, чтобы добавить фото");
    const body = await parseBody(req, AfterPhotoInput);
    if (body instanceof NextResponse) return body;
    const { id } = await params;

    const issue = await prisma.issue.findUnique({ where: { id }, select: { status: true, authorId: true, afterPhotoUrl: true } });
    if (!issue) return apiError(404, "Проблема не найдена");
    if (issue.authorId !== user.id && issue.status !== "resolved") {
      return apiError(403, "Фото «после» можно добавить, когда проблему решат");
    }
    const { count } = await prisma.issue.updateMany({ where: { id, afterPhotoUrl: null }, data: { afterPhotoUrl: body.photo } });
    if (!count) return apiError(409, "Фото «после» уже добавили");
    return NextResponse.json({ afterPhotoUrl: `/api/issues/${id}/photo?after` }, { status: 201 });
  } catch (e) {
    return serverError(e);
  }
}
