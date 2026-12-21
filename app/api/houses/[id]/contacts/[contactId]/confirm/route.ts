import { NextResponse } from "next/server";
import { apiError, serverError } from "@/lib/ai/http";
import { prisma } from "@/lib/db";
import { writer } from "../../../house";

export async function POST(req: Request, { params }: { params: Promise<{ id: string; contactId: string }> }) {
  try {
    const { id, contactId } = await params;
    const user = await writer(req, id);
    if (user instanceof NextResponse) return user;
    if (!(await prisma.houseContact.findFirst({ where: { id: contactId, buildingId: id }, select: { id: true } }))) return apiError(404, "Контакт не найден");
    const key = { contactId_userId: { contactId, userId: user.id } };
    const had = await prisma.houseContactConfirm.findUnique({ where: key });
    if (had) await prisma.houseContactConfirm.delete({ where: key });
    else await prisma.houseContactConfirm.create({ data: { contactId, userId: user.id } });
    const confirms = await prisma.houseContactConfirm.count({ where: { contactId } });
    return NextResponse.json({ confirms, confirmedByMe: !had });
  } catch (e) {
    return serverError(e);
  }
}
