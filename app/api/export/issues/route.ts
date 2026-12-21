import { serverError } from "@/lib/ai/http";
import { prisma } from "@/lib/db";
import { ISSUE_CATEGORY_LABELS, ISSUE_STATUS_LABELS, type IssueCategory, type IssueStatus } from "@/lib/types";
import { vlDay } from "@/lib/utils";

export const dynamic = "force-dynamic";

const cell = (v: string | number | null | undefined) => {
  const s = String(v ?? "");
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(req: Request) {
  try {
    const district = new URL(req.url).searchParams.get("district");
    const issues = await prisma.issue.findMany({
      where: { isExample: false, ...(district && { building: { microdistrict: { districtId: district } } }) },
      orderBy: { createdAt: "desc" },
      select: {
        id: true, createdAt: true, category: true, status: true, lat: true, lng: true, supports: true, duplicateOfId: true,
        building: { select: { address: true, microdistrict: { select: { district: { select: { name: true } } } } } },
        _count: { select: { duplicates: true } },
      },
    });
    const head = ["id", "created", "category", "status", "district", "address", "lat", "lng", "supports", "reports", "is_duplicate_of"];
    const rows = issues.map((i) => [
      i.id,
      vlDay(i.createdAt),
      ISSUE_CATEGORY_LABELS[i.category as IssueCategory] ?? i.category,
      ISSUE_STATUS_LABELS[i.status as IssueStatus] ?? i.status,
      i.building?.microdistrict.district.name,
      i.building?.address,
      i.lat,
      i.lng,
      i.supports,
      1 + i._count.duplicates,
      i.duplicateOfId,
    ]);
    const csv = "﻿" + [head, ...rows].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="issues.csv"',
        "Cache-Control": "public, max-age=300",
      },
    });
  } catch (e) {
    return serverError(e);
  }
}
