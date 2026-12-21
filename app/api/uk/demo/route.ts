import { NextResponse } from "next/server";
import { z } from "zod";
import { endSession, publicUser, startSession } from "@/lib/auth";
import { apiError, parseBody, serverError } from "@/lib/ai/http";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rateLimit";

const DemoInput = z.object({ companyId: z.string({ error: "Выберите компанию" }).min(1, "Выберите компанию").max(100) });

export async function GET() {
  try {
    const companies = await prisma.managementCompany.findMany({
      where: { isDemo: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
    return NextResponse.json(companies);
  } catch (e) {
    return serverError(e);
  }
}

export async function POST(req: Request) {
  try {
    const limited = rateLimit(req, "uk-demo", 20, 10);
    if (limited) return limited;
    const body = await parseBody(req, DemoInput);
    if (body instanceof NextResponse) return body;

    const company = await prisma.managementCompany.findFirst({ where: { id: body.companyId, isDemo: true }, select: { id: true } });
    if (!company) return apiError(404, "Такой демо-компании нет");

    const user =
      (await prisma.user.findFirst({ where: { role: "uk", managementCompanyId: company.id } })) ??
      (await prisma.user.create({ data: { name: "Диспетчер (демо)", role: "uk", managementCompanyId: company.id } }));
    await endSession();
    await startSession(user.id);
    return NextResponse.json({ user: publicUser(user) });
  } catch (e) {
    return serverError(e);
  }
}
