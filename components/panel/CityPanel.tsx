"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useMap, useMapScene } from "@/components/map/MapContext";
import { useIdlePrefetch } from "@/components/map/useIdlePrefetch";
import { plural } from "@/lib/health";
import { districtHref } from "@/lib/nav";

export function CityPanel() {
  useMapScene({ level: "city" });
  const { districts } = useMap();
  useIdlePrefetch(districts.map((d) => districtHref(d.id)));
  return (
    <div className="flex flex-col gap-4 p-4 animate-in fade-in duration-300">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Владивосток</h1>
        <p className="text-muted-foreground">Выберите район, затем ЖК и дом.</p>
      </header>
      <ul className="panel-box flex flex-col p-1.5">
        {districts.map((d) => (
          <li key={d.id}>
            <Link
              href={districtHref(d.id)}
              prefetch={false}
              className="flex items-center gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-muted"
            >
              <span className="size-3 shrink-0 rounded-full ring-2 ring-card" style={{ background: d.color }} />
              <span className="flex-1 font-medium">{d.name}</span>
              <span className={d.openIssues ? "text-sm text-coral" : "text-sm text-muted-foreground"}>
                {d.openIssues
                  ? `${d.openIssues} ${plural(d.openIssues, ["проблема", "проблемы", "проблем"])}`
                  : "без проблем"}
              </span>
              <ChevronRight className="size-4 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-sm text-muted-foreground">
        <Link href="/uk/rating" prefetch className="underline-offset-4 hover:text-foreground hover:underline">
          Рейтинг управляющих компаний
        </Link>
        <a href="/api/export/issues" download className="underline-offset-4 hover:text-foreground hover:underline">
          Скачать заявки (CSV)
        </a>
      </div>
    </div>
  );
}
