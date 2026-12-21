import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { apiError, parseBody, serverError } from "@/lib/ai/http";
import { median, MIN_NEIGHBOURS, SharedBillRow, SharedBillsBody } from "@/lib/billShare";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rateLimit";

const NOT_SIGNED_IN = "Войдите, чтобы делиться суммами";
const Query = SharedBillRow.pick({ buildingId: true, kind: true, period: true });

export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams;
    const parsed = Query.safeParse({ buildingId: q.get("building"), kind: q.get("kind"), period: q.get("period") });
    if (!parsed.success) return apiError(400, "Укажите дом, вид квитанции и месяц");
    const user = await currentUser();
    const rows = await prisma.sharedBill.findMany({
      where: { ...parsed.data, ...(user && { userId: { not: user.id } }) },
      select: { total: true },
    });
    const count = rows.length;
    return NextResponse.json(count >= MIN_NEIGHBOURS ? { count, median: Math.round(median(rows.map((r) => r.total)) * 100) / 100 } : { count });
  } catch (e) {
    return serverError(e);
  }
}

export async function PUT(req: Request) {
  try {
    const limited = rateLimit(req, "bills-share", 30, 10);
    if (limited) return limited;
    const user = await currentUser();
    if (!user) return apiError(401, NOT_SIGNED_IN);
    const body = await parseBody(req, SharedBillsBody);
    if (body instanceof NextResponse) return body;
    const known = new Set(
      (await prisma.building.findMany({ where: { id: { in: [...new Set(body.bills.map((b) => b.buildingId))] } }, select: { id: true } })).map((b) => b.id),
    );
    const rows = new Map(body.bills.filter((b) => known.has(b.buildingId)).map((b) => [`${b.buildingId}|${b.kind}|${b.period}`, { ...b, userId: user.id }]));
    const data = [...rows.values()];
    await prisma.$transaction([prisma.sharedBill.deleteMany({ where: { userId: user.id } }), prisma.sharedBill.createMany({ data })]);
    return NextResponse.json({ shared: data.length });
  } catch (e) {
    return serverError(e);
  }
}

export async function DELETE(req: Request) {
  try {
    const limited = rateLimit(req, "bills-share", 30, 10);
    if (limited) return limited;
    const user = await currentUser();
    if (!user) return apiError(401, NOT_SIGNED_IN);
    await prisma.sharedBill.deleteMany({ where: { userId: user.id } });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return serverError(e);
  }
}
