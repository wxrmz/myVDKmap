import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, parseBody, serverError } from "@/lib/ai/http";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { houseExists, noHouse, writer } from "../house";

type Ctx = { params: Promise<{ id: string }> };
const PostInput = z.object({
  text: z.string({ error: "Напишите объявление" }).trim().min(1, "Напишите объявление").max(2000, "Объявление — не длиннее 2000 символов"),
});

export async function GET(_req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    if (!(await houseExists(id))) return noHouse();
    const user = await currentUser();
    const posts = await prisma.housePost.findMany({ where: { buildingId: id }, orderBy: { createdAt: "desc" }, take: 50 });
    return NextResponse.json({
      posts: posts.map((p) => ({ id: p.id, text: p.text, createdAt: p.createdAt.toISOString(), mine: p.userId === user?.id })),
    });
  } catch (e) {
    return serverError(e);
  }
}

export async function POST(req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const user = await writer(req, id);
    if (user instanceof NextResponse) return user;
    const body = await parseBody(req, PostInput);
    if (body instanceof NextResponse) return body;
    const p = await prisma.housePost.create({ data: { buildingId: id, userId: user.id, text: body.text } });
    return NextResponse.json({ post: { id: p.id, text: p.text, createdAt: p.createdAt.toISOString(), mine: true } });
  } catch (e) {
    return serverError(e);
  }
}

export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const user = await writer(req, id);
    if (user instanceof NextResponse) return user;
    const postId = new URL(req.url).searchParams.get("post") ?? "";
    const { count } = await prisma.housePost.deleteMany({ where: { id: postId, buildingId: id, userId: user.id } });
    if (!count) return apiError(404, "Объявление не найдено");
    return NextResponse.json({ ok: true });
  } catch (e) {
    return serverError(e);
  }
}
