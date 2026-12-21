"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { CABINET_EVENT, DEFAULT_SETTINGS, rawCabinet, readRaw, type Cabinet } from "@/lib/cabinet";
import type { HouseSummaryDTO } from "@/lib/types";

export function CabinetSection({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="panel-box flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;

export function useHouseSummaries(ids: string[]) {
  const key = ids.join(",");
  const [state, setState] = useState<{ key: string; houses: HouseSummaryDTO[] } | null>(null);
  useEffect(() => {
    if (!key) return;
    const ctrl = new AbortController();
    fetch(`/api/cabinet/houses?ids=${encodeURIComponent(key)}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<HouseSummaryDTO[]>) : []))
      .then((houses) => setState({ key, houses }))
      .catch(() => {
        if (!ctrl.signal.aborted) setState({ key, houses: [] });
      });
    return () => ctrl.abort();
  }, [key]);
  if (!key) return [];
  return state?.key === key ? state.houses : null;
}

function subscribe(cb: () => void) {
  window.addEventListener(CABINET_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CABINET_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function useCabinet(): Cabinet {
  const raw = useSyncExternalStore(subscribe, rawCabinet, () => null);
  return useMemo(() => readRaw(raw), [raw]);
}

export function useFontScale() {
  const scale = (useCabinet().settings ?? DEFAULT_SETTINGS).fontScale;
  useEffect(() => {
    document.documentElement.style.fontSize = scale === 1 ? "" : `${scale * 100}%`;
  }, [scale]);
}
