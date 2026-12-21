"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { FeedItem, FeedKind } from "@/lib/feed";
import { houseHref } from "@/lib/nav";
import { cn, dayLabel } from "@/lib/utils";
import { CabinetSection, Empty, useCabinet } from "./shared";

const LAST_SEEN = "feed:lastSeen";
const TONE: Record<FeedKind, string> = {
  work_soon: "bg-work",
  work_now: "bg-work",
  work_done: "bg-work",
  issue_new: "bg-coral",
  issue_status: "bg-turquoise",
  issue_reply: "bg-turquoise",
};

export function HouseFeed() {
  const { houses } = useCabinet();
  const key = houses.join(",");
  const [state, setState] = useState<{ key: string; items: FeedItem[]; lastSeen: string } | null>(null);

  useEffect(() => {
    if (!key) return;
    const ctrl = new AbortController();
    fetch(`/api/feed?ids=${encodeURIComponent(key)}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<FeedItem[]>) : []))
      .catch(() => [])
      .then((items) => {
        if (ctrl.signal.aborted) return;
        let lastSeen = "";
        try {
          lastSeen = localStorage.getItem(LAST_SEEN) ?? "";
          localStorage.setItem(LAST_SEEN, new Date().toISOString());
        } catch {
        }
        setState({ key, items, lastSeen });
      });
    return () => ctrl.abort();
  }, [key]);

  if (!key) return null;
  const loaded = state?.key === key ? state : null;
  return (
    <CabinetSection title="Что нового у моих домов">
      {!loaded ? (
        <Skeleton className="h-16 w-full" />
      ) : loaded.items.length ? (
        <ul className="flex flex-col divide-y divide-border">
          {loaded.items.map((i) => {
            const unread = Boolean(loaded.lastSeen) && i.at > loaded.lastSeen;
            return (
              <li key={i.id} className="flex items-start gap-3 py-3">
                <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", TONE[i.kind])} />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <Link href={i.href} prefetch className={cn("underline-offset-4 hover:underline", unread ? "font-semibold" : "font-medium")}>
                    {i.title}
                  </Link>
                  <span className="line-clamp-2 text-sm text-muted-foreground">
                    {i.text}
                    {i.news && " · из новостей"}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    <Link href={houseHref(i.houseId)} prefetch className="underline-offset-4 hover:underline">
                      {i.address}
                    </Link>
                    {!i.kind.startsWith("work_") && ` · ${dayLabel(i.at)}`}
                  </span>
                </div>
                {unread && <span className="mt-1 shrink-0 rounded-full bg-primary px-2 text-xs font-medium text-primary-foreground">новое</span>}
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>За последний месяц у ваших домов ничего не случилось.</Empty>
      )}
    </CabinetSection>
  );
}
