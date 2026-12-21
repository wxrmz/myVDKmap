import { prisma } from "@/lib/db";

const NEAR_METERS = 60;
const DAYS = 30;

type Place = { buildingId: string | null; lat: number; lng: number; category: string };
type Candidate = Place & { id: string; status: string; duplicateOfId: string | null; createdAt: Date };

function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const s = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(s));
}

export function matchDuplicate(report: Place, issues: Candidate[], now = new Date()): Candidate | null {
  const since = now.getTime() - DAYS * 86_400_000;
  const hits = issues.filter(
    (i) =>
      i.category === report.category &&
      i.status !== "resolved" &&
      i.duplicateOfId === null &&
      i.createdAt.getTime() >= since &&
      ((report.buildingId !== null && i.buildingId === report.buildingId) || haversine(report, i) <= NEAR_METERS),
  );
  return hits.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0] ?? null;
}

export async function findDuplicate(report: Place) {
  const now = new Date();
  const dLat = (NEAR_METERS * 1.5) / 111_320;
  const dLng = dLat / Math.cos((report.lat * Math.PI) / 180);
  const rows = await prisma.issue.findMany({
    where: {
      category: report.category,
      status: { not: "resolved" },
      duplicateOfId: null,
      createdAt: { gte: new Date(now.getTime() - DAYS * 86_400_000) },
      OR: [
        ...(report.buildingId ? [{ buildingId: report.buildingId }] : []),
        { lat: { gte: report.lat - dLat, lte: report.lat + dLat }, lng: { gte: report.lng - dLng, lte: report.lng + dLng } },
      ],
    },
    select: { id: true, buildingId: true, lat: true, lng: true, category: true, status: true, duplicateOfId: true, createdAt: true },
  });
  return matchDuplicate(report, rows, now);
}
