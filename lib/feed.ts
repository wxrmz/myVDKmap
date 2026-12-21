import { prisma } from "@/lib/db";
import { issueHref, workHref } from "@/lib/nav";
import { ISSUE_CATEGORY_LABELS, ISSUE_STATUS_LABELS, WORK_KIND_LABELS, type IssueCategory, type IssueStatus, type WorkKind } from "@/lib/types";
import { vlDay } from "@/lib/utils";

export type FeedKind = "work_soon" | "work_now" | "work_done" | "issue_new" | "issue_status" | "issue_reply";

export interface FeedItem {
  id: string;
  kind: FeedKind;
  at: string;
  houseId: string;
  address: string;
  title: string;
  text: string;
  href: string;
  news?: boolean;
}

const DAY = 86_400_000;
const WINDOW_DAYS = 7;
const MAX_ITEMS = 50;
const shortDay = (d: Date) => d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "Asia/Vladivostok" });

export function workPhase(start: Date, end: Date | null, now: number): { kind: FeedKind; at: number } | null {
  const today = vlDay(now);
  if (end && vlDay(end) < today) return now - end.getTime() <= WINDOW_DAYS * DAY ? { kind: "work_done", at: end.getTime() } : null;
  if (vlDay(start) <= today) return { kind: "work_now", at: start.getTime() };
  return start.getTime() - now <= WINDOW_DAYS * DAY ? { kind: "work_soon", at: start.getTime() - WINDOW_DAYS * DAY } : null;
}

export function mergeFeed(items: FeedItem[]): FeedItem[] {
  const byId = new Map<string, FeedItem>();
  for (const i of items) if (!byId.has(i.id)) byId.set(i.id, i);
  return [...byId.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, MAX_ITEMS);
}

export async function houseFeed(ids: string[], since = new Date(Date.now() - 30 * DAY)): Promise<FeedItem[]> {
  const now = Date.now();
  const houses = { in: ids.slice(0, 20) };
  const [impacts, issues, replies] = await Promise.all([
    prisma.cityWorkImpact.findMany({
      where: {
        buildingId: houses,
        work: { startDate: { lte: new Date(now + WINDOW_DAYS * DAY) }, OR: [{ endDate: null }, { endDate: { gte: new Date(now - (WINDOW_DAYS + 1) * DAY) } }] },
      },
      include: { work: true, building: { select: { address: true } } },
    }),
    prisma.issue.findMany({
      where: { buildingId: houses, duplicateOfId: null, createdAt: { gte: since } },
      include: { building: { select: { address: true } } },
    }),
    prisma.issueReply.findMany({
      where: {
        createdAt: { gte: since },
        issue: { buildingId: houses, duplicateOfId: null },
        OR: [{ managementCompanyId: { not: null } }, { status: { not: null } }],
      },
      include: { issue: { select: { id: true, title: true, buildingId: true, building: { select: { address: true } } } } },
    }),
  ]);

  const items: FeedItem[] = [];
  for (const { work, buildingId, building } of impacts) {
    const phase = workPhase(work.startDate, work.endDate, now);
    if (!phase) continue;
    const when =
      phase.kind === "work_soon" ? `начало ${shortDay(work.startDate)}` : phase.kind === "work_done" ? `закончились ${shortDay(work.endDate!)}` : work.endDate ? `идут до ${shortDay(work.endDate)}` : "идут сейчас";
    items.push({
      id: `work:${work.id}`,
      kind: phase.kind,
      at: new Date(phase.at).toISOString(),
      houseId: buildingId,
      address: building.address,
      title: work.title,
      text: `${WORK_KIND_LABELS[work.kind as WorkKind] ?? WORK_KIND_LABELS.other} · ${when}`,
      href: workHref(work.id),
      ...(work.sourceUrl ? { news: true } : {}),
    });
  }
  for (const i of issues) {
    if (!i.buildingId || !i.building) continue;
    items.push({
      id: `issue:${i.id}`,
      kind: "issue_new",
      at: i.createdAt.toISOString(),
      houseId: i.buildingId,
      address: i.building.address,
      title: i.title,
      text: `Новая проблема · ${ISSUE_CATEGORY_LABELS[i.category as IssueCategory] ?? ISSUE_CATEGORY_LABELS.other}`,
      href: issueHref(i.id),
    });
  }
  for (const r of replies) {
    if (!r.issue.buildingId || !r.issue.building) continue;
    const status = r.status ? ISSUE_STATUS_LABELS[r.status as IssueStatus] : null;
    items.push({
      id: `reply:${r.id}`,
      kind: status ? "issue_status" : "issue_reply",
      at: r.createdAt.toISOString(),
      houseId: r.issue.buildingId,
      address: r.issue.building.address,
      title: r.issue.title,
      text: status ? `Статус: ${status.toLowerCase()}${r.text ? ` · ${r.text}` : ""}` : `Ответ управляющей компании: ${r.text}`,
      href: issueHref(r.issue.id),
    });
  }
  return mergeFeed(items);
}
