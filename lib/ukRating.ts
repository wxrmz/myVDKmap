import { prisma } from "@/lib/db";

const MIN_ISSUES = 3;
const DAY = 86_400_000;

export interface RatingIssue {
  id: string;
  status: string;
  createdAt: Date;
  dueAt: Date | null;
  duplicateOfId: string | null;
  companyId: string | null;
}
interface RatingReply {
  issueId: string;
  createdAt: Date;
}
export interface UkRatingRow {
  id: string;
  name: string;
  total: number;
  stats: { resolvedShare: number; medianReplyDays: number | null; overdue: number } | null;
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function ukRating(
  companies: { id: string; name: string }[],
  issues: RatingIssue[],
  replies: RatingReply[],
  now = new Date(),
): UkRatingRow[] {
  const firstReply = new Map<string, number>();
  for (const r of replies) {
    const t = r.createdAt.getTime();
    if (t < (firstReply.get(r.issueId) ?? Infinity)) firstReply.set(r.issueId, t);
  }
  const rows = companies.map((c): UkRatingRow => {
    const own = issues.filter((i) => i.companyId === c.id && !i.duplicateOfId);
    if (own.length < MIN_ISSUES) return { ...c, total: own.length, stats: null };
    const replyDays = own.flatMap((i) => {
      const t = firstReply.get(i.id);
      return t === undefined ? [] : [(t - i.createdAt.getTime()) / DAY];
    });
    return {
      ...c,
      total: own.length,
      stats: {
        resolvedShare: own.filter((i) => i.status === "resolved").length / own.length,
        medianReplyDays: median(replyDays),
        overdue: own.filter((i) => i.status !== "resolved" && i.dueAt && i.dueAt < now).length,
      },
    };
  });
  return rows.sort((a, b) => {
    if (!a.stats || !b.stats) return a.stats ? -1 : b.stats ? 1 : b.total - a.total;
    return b.stats.resolvedShare - a.stats.resolvedShare || (a.stats.medianReplyDays ?? Infinity) - (b.stats.medianReplyDays ?? Infinity);
  });
}

export async function getUkRating() {
  const [companies, issues, replies] = await Promise.all([
    prisma.managementCompany.findMany({ where: { isDemo: false }, select: { id: true, name: true } }),
    prisma.issue.findMany({
      where: { duplicateOfId: null, isExample: false, building: { managementCompanyId: { not: null } } },
      select: { id: true, status: true, createdAt: true, dueAt: true, duplicateOfId: true, building: { select: { managementCompanyId: true } } },
    }),
    prisma.issueReply.findMany({ select: { issueId: true, createdAt: true } }),
  ]);
  return ukRating(companies, issues.map(({ building, ...i }) => ({ ...i, companyId: building?.managementCompanyId ?? null })), replies).filter(
    (r) => r.total > 0,
  );
}
