import { NextResponse } from "next/server";
import { apiError, serverError } from "@/lib/ai/http";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { IssueStatus } from "@/lib/types";
import { isOverdue, type UkIssueDTO } from "@/lib/ukAccess";

export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return apiError(401, "Войдите как управляющая компания");
    if (user.role !== "uk" || !user.managementCompanyId) return apiError(403, "Этот раздел только для управляющих компаний");

    const company = await prisma.managementCompany.findUnique({ where: { id: user.managementCompanyId }, select: { isDemo: true } });
    const rows = await prisma.issue.findMany({
      where: {
        duplicateOfId: null,
        ...(company?.isDemo ? { isExample: true } : { isExample: false, building: { managementCompanyId: user.managementCompanyId } }),
      },
      select: {
        id: true,
        title: true,
        status: true,
        createdAt: true,
        dueAt: true,
        supports: true,
        building: { select: { address: true } },
        _count: { select: { replies: true, duplicates: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    const now = Date.now();
    const issues: UkIssueDTO[] = rows.map((i) => ({
      id: i.id,
      title: i.title,
      status: i.status as IssueStatus,
      address: i.building?.address ?? "",
      createdAt: i.createdAt.toISOString(),
      dueAt: i.dueAt?.toISOString() ?? null,
      overdue: isOverdue(i.dueAt, i.status, now),
      supports: i.supports,
      reports: i._count.duplicates + 1,
      replies: i._count.replies,
    }));
    issues.sort((a, b) => Number(a.status === "resolved") - Number(b.status === "resolved"));
    return NextResponse.json(issues);
  } catch (e) {
    return serverError(e);
  }
}
