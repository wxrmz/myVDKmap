import { prisma } from "@/lib/db";
import { apiError, serverError } from "@/lib/ai/http";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const after = new URL(req.url).searchParams.has("after");
    const row = await prisma.issue.findUnique({ where: { id }, select: { photoUrl: true, afterPhotoUrl: true } });
    const m = /^data:(image\/(?:jpeg|png|gif|webp|heic|avif));base64,([\w+/=]*)$/.exec((after ? row?.afterPhotoUrl : row?.photoUrl) ?? "");
    if (!m) return apiError(404, "Фото не найдено");
    return new Response(Buffer.from(m[2], "base64"), {
      headers: {
        "Content-Type": m[1],
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (e) {
    return serverError(e);
  }
}
