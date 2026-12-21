import type { IssueCategory } from "./types";

interface Point {
  lat: number;
  lng: number;
}

interface HeatCell extends Point {
  count: number;
}

const M_PER_DEG = 111_320;

export function heatGrid(points: Point[], cell = 300): HeatCell[] {
  if (!points.length) return [];
  const k = Math.cos((points[0].lat * Math.PI) / 180);
  const cells = new Map<string, { lat: number; lng: number; count: number }>();
  for (const p of points) {
    const key = `${Math.floor((p.lat * M_PER_DEG) / cell)}:${Math.floor((p.lng * M_PER_DEG * k) / cell)}`;
    const c = cells.get(key) ?? { lat: 0, lng: 0, count: 0 };
    c.lat += p.lat;
    c.lng += p.lng;
    c.count += 1;
    cells.set(key, c);
  }
  return [...cells.values()]
    .map((c) => ({ lat: c.lat / c.count, lng: c.lng / c.count, count: c.count }))
    .sort((a, b) => b.count - a.count);
}

const STORM: IssueCategory[] = ["flooding", "road", "yard", "other"];
const STORM_MS = 72 * 3600_000;

export const isStormIssue = (i: { category: IssueCategory; createdAt: string }, now = Date.now()) =>
  STORM.includes(i.category) && now - Date.parse(i.createdAt) <= STORM_MS;
