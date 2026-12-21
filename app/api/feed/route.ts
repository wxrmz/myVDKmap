import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { apiError, serverError } from "@/lib/ai/http";
import { houseFeed } from "@/lib/feed";

const Query = z.object({
  ids: z
    .string()
    .transform((s) => [...new Set(s.split(",").filter(Boolean))])
    .pipe(z.array(z.string().max(100)).min(1, "Нужен хотя бы один дом").max(20, "Не больше 20 домов")),
  since: z.iso.datetime({ offset: true, error: "Дата в формате ISO" }).optional(),
});

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const parsed = Query.safeParse({ ids: p.get("ids") ?? "", since: p.get("since") ?? undefined });
  if (!parsed.success) {
    return apiError(400, "Проверьте данные", parsed.error.issues.map((i) => ({ path: i.path.join(".") || "query", message: i.message })));
  }
  try {
    return NextResponse.json(await houseFeed(parsed.data.ids, parsed.data.since ? new Date(parsed.data.since) : undefined));
  } catch (e) {
    return serverError(e);
  }
}
