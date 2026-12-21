"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { HistoryMonth } from "./houseHistory";

const NAMES: Record<string, string> = { issues: "Проблем сообщили", works: "Работ началось" };

export default function HistoryChart({ data }: { data: HistoryMonth[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 4 }} barGap={2}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="short" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
        <YAxis width={24} allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
        <Tooltip
          cursor={{ fill: "var(--muted)" }}
          formatter={(v, name) => [Number(v), NAMES[String(name)] ?? String(name)]}
          labelFormatter={(_, p) => p[0]?.payload.label ?? ""}
          contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12, color: "var(--foreground)" }}
        />
        <Bar dataKey="issues" fill="var(--coral)" radius={[4, 4, 0, 0]} maxBarSize={16} />
        <Bar dataKey="works" fill="var(--work)" radius={[4, 4, 0, 0]} maxBarSize={16} />
      </BarChart>
    </ResponsiveContainer>
  );
}
