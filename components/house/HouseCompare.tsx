"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMapScene } from "@/components/map/MapContext";
import { CloseButton } from "@/components/panel/CloseButton";
import { SearchBox } from "@/components/search/SearchBox";
import { compareHref, houseHref } from "@/lib/nav";
import type { BuildingPassportDTO } from "@/lib/types";
import { cn } from "@/lib/utils";
import { compareRows } from "./compareRows";
import { Section } from "./Section";
import { ShareButton } from "./ShareButton";

export function HouseCompare({ a, b }: { a: BuildingPassportDTO; b: BuildingPassportDTO }) {
  const router = useRouter();
  const [picking, setPicking] = useState(false);
  const [x, y] = [a.building, b.building];
  useMapScene({
    level: "house",
    districtId: x.district?.id,
    buildings: [
      { id: x.id, lat: x.lat, lng: x.lng },
      { id: y.id, lat: y.lat, lng: y.lng },
    ],
  });
  const rows = compareRows(a, b);

  return (
    <div className="flex flex-col gap-4 p-4 animate-in fade-in duration-300">
      <header className="relative flex flex-col gap-3 pr-8">
        <CloseButton href={houseHref(x.id)} label="Закрыть сравнение" />
        <h1 className="text-2xl font-semibold tracking-tight">Сравнение домов</h1>
        <div className="flex items-center gap-2">
          <Button variant="outline" className="h-10 rounded-full" onClick={() => router.replace(compareHref(y.id, x.id))}>
            <ArrowLeftRight /> Поменять местами
          </Button>
          <ShareButton title={`${x.address} и ${y.address}`} />
        </div>
      </header>

      <Section title="Дома">
        <div className="grid grid-cols-2 gap-3 text-sm">
          {[x, y].map((h) => (
            <Link key={h.id} href={houseHref(h.id)} prefetch className="flex flex-col gap-0.5 font-medium underline-offset-4 hover:underline">
              {h.address}
              {h.district && <span className="text-xs font-normal text-muted-foreground">{h.district.name} район</span>}
            </Link>
          ))}
        </div>
        {picking ? (
          <SearchBox inputId="compare-house" autoFocus onSelect={(r) => router.push(compareHref(x.id, r.id))} />
        ) : (
          <button type="button" onClick={() => setPicking(true)} className="self-start text-sm font-medium underline-offset-4 hover:underline">
            Выбрать другой дом для сравнения
          </button>
        )}
      </Section>

      <Section title="Факты">
        <dl className="flex flex-col divide-y divide-border text-sm">
          {rows.map((r) => (
            <div key={r.label} className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0">
              <dt className="text-xs text-muted-foreground">{r.label}</dt>
              <dd className="grid grid-cols-2 gap-3">
                <span className={cn(r.better === "a" && "font-semibold", r.alert?.a && "text-coral")}>{r.a}</span>
                <span className={cn(r.better === "b" && "font-semibold", r.alert?.b && "text-coral")}>{r.b}</span>
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted-foreground">Жирным — где дом лучше: здоровье выше, открытых проблем меньше.</p>
      </Section>
    </div>
  );
}
