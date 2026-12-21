"use client";

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { Building2, Construction, House } from "lucide-react";
import { heatGrid, isStormIssue } from "@/lib/heat";
import type * as MapGL from "@2gis/mapgl/types";
import { complexHref, districtHref, houseHref, issueHref, workHref } from "@/lib/nav";
import type { CityWorkDTO, DistrictWithCountsDTO, MapComplexDTO, MapIssueDTO, UnsafeHouseDTO } from "@/lib/types";
import { cn, vlDay } from "@/lib/utils";
import type { ThemeSwitchDetail } from "@/components/ThemeToggle";
import { useMap, type MapLayers, type MapLevel, type MapScene } from "./MapContext";
import { MapTip, setTip, TIP_WIDTH, type Tip, type TipTarget } from "./MapTip";
import { isPhone } from "./navMotion";
import { clusterByDistance, insideDistrict, type DistrictShape } from "./shapes";

const KEY = process.env.NEXT_PUBLIC_2GIS_KEY ?? "";
const STYLES = { light: "c080bb6a-8134-4993-93a1-5b4d8c36a59b", dark: "e05ac437-fcc2-4845-ad74-b1de9ce07555" };
type Theme = keyof typeof STYLES;
const START_CENTER = [132.023, 43.196];
const START_ZOOM = 11.2;
const startView = (): [number[], number] => (isPhone() ? [[131.977, 43.16], 10.75] : [START_CENTER, START_ZOOM]);
const PITCH: Record<MapLevel, number> = { city: 0, district: 35, complex: 55, house: 60 };
const ZOOM = { complex: 17, house: 17.5 };
const HOUSE_CLICK_ZOOM = 15.5;
const FLY_MS = 1400;
const FIT_MS = 1200;
const EASING = "easeInOutCubic" as const;
const FRAME_PAD = { top: 24, right: 24, bottom: 24, left: 24 };
const COMPARE_PAD = { top: 120, right: 120, bottom: 120, left: 120 };
const CLUSTER_PX = 48;

function districtLook(color: string, theme: Theme, chosen: boolean, focused: boolean) {
  const light = theme === "light";
  const fill = !focused ? (light ? 0.34 : 0.2) : chosen ? 0.05 : light ? 0.18 : 0.12;
  return { color: rgba(color, fill), strokeColor: rgba(color, 1), strokeWidth: (light ? 2 : 1) + (chosen ? 1 : 0) };
}

const otherTheme = (t: Theme): Theme => (t === "light" ? "dark" : "light");
const setAlt = (api: Api | null, theme: Theme) => {
  if (!api?.alt) return;
  const show = theme !== api.base;
  if (show) syncCamera(api.map, api.alt);
  api.alt.getContainer().style.opacity = show ? "1" : "0";
};
const altShown = (alt: MapGL.Map) => alt.getContainer().style.opacity === "1";
function syncCamera(from: MapGL.Map, to: MapGL.Map) {
  to.setCenter(from.getCenter(), { animate: false });
  to.setZoom(from.getZoom(), { animate: false });
  to.setRotation(from.getRotation(), { animate: false });
  to.setPitch(from.getPitch(), { animate: false });
}
const selectOn = (maps: (MapGL.Map | undefined)[], ids: string[]) => maps.forEach((m) => m?.setSelectedObjects(ids));

let readySent = false;
function announceReady() {
  if (readySent) return;
  readySent = true;
  window.dispatchEvent(new Event("map:ready"));
}

interface GisBuilding {
  id: string;
  point?: { lat: number; lon: number };
  address?: { components?: { street?: string; number?: string }[] };
}
const buildings = new Map<string, Promise<GisBuilding | null>>();
const CATALOG = "https://catalog.api.2gis.com/3.0/items";
function catalog(query: string) {
  let hit = buildings.get(query);
  if (!hit) {
    hit = fetch(`${CATALOG}/${query}&fields=items.point,items.address&key=${KEY}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ result?: { items?: GisBuilding[] } }>) : null))
      .then((j) => j?.result?.items?.[0] ?? null)
      .catch(() => null);
    buildings.set(query, hit);
  }
  return hit;
}
const buildingAt = (lat: number, lng: number) => catalog(`geocode?lat=${lat}&lon=${lng}&type=building&radius=20`);
const gisId = (id: string) => id.split("_")[0];
const buildingIdAt = (lat: number, lng: number) => buildingAt(lat, lng).then((b) => (b ? gisId(b.id) : null));
const clickedBuilding = new Map<string, string>();
let houseSelection: string[] = [];

async function passportAt(lngLat: number[], objectId?: string) {
  const b = await (objectId ? catalog(`byid?id=${gisId(objectId)}`) : buildingAt(lngLat[1], lngLat[0]));
  const a = b?.address?.components?.find((c) => c.street && c.number);
  if (!b?.point || !a) return null;
  const q = new URLSearchParams({
    gisId: gisId(b.id),
    lat: String(b.point.lat),
    lng: String(b.point.lon),
    street: a.street!,
    number: a.number!,
  });
  const res = await fetch(`/api/buildings/at?${q}`).catch(() => null);
  return res?.ok ? ((await res.json()) as { id: string }).id : null;
}

const rgba = (hex: string, alpha: number) =>
  `${hex}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0")}`;

function fly(map: MapGL.Map, center: number[], zoom: number, pitch: number) {
  map.setCenter(center, { duration: FLY_MS, easing: EASING });
  map.setZoom(zoom, { duration: FLY_MS, easing: EASING, useHeightForAnimation: true });
  map.setPitch(pitch, { duration: FLY_MS, easing: EASING });
}

interface Latest {
  districts: DistrictWithCountsDTO[];
  complexes: MapComplexDTO[];
  shapes: Record<string, DistrictShape>;
  focus?: string;
  push: (href: string) => void;
}

function createUi(gl: typeof MapGL, map: MapGL.Map, alt: MapGL.Map | undefined, base: Theme, latest: { current: Latest }) {
  let district: { id: string; x: number; y: number } | null = null;
  let onMarker = false;
  let lit: { id: string; polygons: MapGL.Polygon[] } | null = null;
  let frame = 0;

  const place = (x: number, y: number) => {
    const [w] = map.getSize();
    const half = TIP_WIDTH / 2 + 8;
    return { x: w < half * 2 ? w / 2 : Math.min(Math.max(x, half), w - half), y };
  };
  const centerOf = (el: HTMLElement) => {
    const box = map.getContainer().getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return place(r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top);
  };
  const districtTip = (): Tip | null => {
    if (!district || district.id === latest.current.focus) return null;
    const { districts, complexes } = latest.current;
    const d = districts.find((x) => x.id === district?.id);
    if (!d) return null;
    const count = complexes.filter((c) => c.districtId === d.id).length;
    return { target: { kind: "district", district: d, complexes: count }, ...place(district.x, district.y) };
  };
  const relight = () => {
    frame = 0;
    const id = district && district.id !== latest.current.focus ? district.id : null;
    if ((lit?.id ?? null) === id) return;
    lit?.polygons.forEach((p) => p.destroy());
    lit = null;
    const { shapes, districts, focus } = latest.current;
    const shape = id ? shapes[id] : undefined;
    const color = districts.find((d) => d.id === id)?.color;
    if (!id || !shape || !color) return;
    const draw = (on: MapGL.Map, alpha: number) =>
      shape.parts.map((coordinates) => new gl.Polygon(on, { coordinates, color: rgba(color, alpha), strokeWidth: 0, interactive: false, zIndex: 1 }));
    const alpha = (t: Theme) => (focus ? 0.2 : t === "light" ? 0.32 : 0.3);
    lit = { id, polygons: [...draw(map, alpha(base)), ...(alt ? draw(alt, alpha(otherTheme(base))) : [])] };
  };
  const hide = () => {
    onMarker = false;
    setTip(null);
  };
  map.on("movestart", hide);
  const point = (lngLat: number[]) =>
    window.dispatchEvent(new CustomEvent<MapClickDetail>("map:click", { detail: { lng: lngLat[0], lat: lngLat[1] } }));
  const click = (lngLat: number[], objectId?: string, orElse?: () => void) => {
    if (picking()) return point(lngLat);
    if (map.getZoom() < HOUSE_CLICK_ZOOM) return orElse?.();
    if (objectId) selectOn([map, alt], [gisId(objectId)]);
    passportAt(lngLat, objectId).then((id) => {
      if (id && objectId) clickedBuilding.set(id, gisId(objectId));
      if (id && !picking()) latest.current.push(houseHref(id));
      else if (!id && objectId) selectOn([map, alt], houseSelection);
    });
  };
  map.on("click", (e) => {
    hide();
    click(e.lngLat, e.target?.id);
  });

  return {
    district(id: string | null, point?: number[]) {
      district = id && point ? { id, x: point[0], y: point[1] } : null;
      map.getContainer().style.cursor = id ? "pointer" : "";
      frame ||= requestAnimationFrame(relight);
      if (!onMarker) setTip(districtTip());
    },
    marker(target: TipTarget | null, el?: HTMLElement) {
      onMarker = target !== null;
      setTip(target && el ? { target, ...centerOf(el) } : districtTip());
    },
    click,
    go(href: string) {
      if (picking()) return;
      latest.current.push(href);
    },
    restyle() {
      lit?.polygons.forEach((p) => p.destroy());
      lit = null;
      frame ||= requestAnimationFrame(relight);
    },
    destroy() {
      cancelAnimationFrame(frame);
      lit?.polygons.forEach((p) => p.destroy());
      hide();
    },
  };
}

const picking = () => document.documentElement.dataset.mapPick !== undefined;

export interface MapClickDetail {
  lat: number;
  lng: number;
}

type Ui = ReturnType<typeof createUi>;
interface Api {
  gl: typeof MapGL;
  map: MapGL.Map;
  base: Theme;
  alt?: MapGL.Map;
  ui: Ui;
}

export function MapView({ className }: { className?: string }) {
  const { districts, complexes, works, issues, shapes, scene, layers, insets } = useMap();
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const theme: Theme = resolvedTheme === "dark" ? "dark" : "light";
  const focus = scene.level === "city" ? undefined : scene.districtId;
  const containerRef = useRef<HTMLDivElement>(null);
  const insetsRef = useRef(insets);
  const latest = useRef<Latest>({ districts, complexes, shapes, focus, push: router.push });
  const [api, setApi] = useState<Api | null>(null);
  const [houseZoom, setHouseZoom] = useState(false);

  useEffect(() => {
    latest.current = { districts, complexes, shapes, focus, push: router.push };
    insetsRef.current = insets;
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let cancelled = false;
    let created: Api | undefined;
    if (!KEY) return void setTimeout(announceReady);
    import("@2gis/mapgl")
      .then(({ load }) => load())
      .then((gl) => {
        if (cancelled) return;
        const base: Theme = document.documentElement.classList.contains("dark") ? "dark" : "light";
        const view = {
          key: KEY,
          center: startView()[0],
          zoom: startView()[1],
          minZoom: 8,
          maxZoom: 18,
          maxPitch: PITCH.house,
          lowZoomMaxPitch: PITCH.house,
          padding: insetsRef.current,
          controlsLayoutPadding: insetsRef.current,
          lang: "ru",
          enableTrackResize: true,
        };
        const map = new gl.Map(el, {
          ...view,
          style: STYLES[base],
          zoomControl: "bottomRight",
        });
        const altEl = document.createElement("div");
        altEl.style.cssText = "position:absolute;inset:0;pointer-events:none;opacity:0";
        map.getCanvas().after(altEl);
        const alt = new gl.Map(altEl, { ...view, style: STYLES[otherTheme(base)], zoomControl: false });
        map.once("idle", announceReady);
        created = { gl, map, base, alt, ui: createUi(gl, map, alt, base, latest) };
        setApi(created);
      })
      .catch(announceReady);
    return () => {
      cancelled = true;
      created?.ui.destroy();
      created?.alt?.destroy();
      created?.map.destroy();
    };
  }, []);

  useEffect(() => {
    const alt = api?.alt;
    if (!api || !alt) return;
    const main = api.map;
    let frame = 0;
    const sync = () => {
      frame = 0;
      syncCamera(main, alt);
    };
    const queue = () => {
      if (altShown(alt)) frame ||= requestAnimationFrame(sync);
    };
    const events = ["move", "zoom", "rotation", "pitch"] as const;
    events.forEach((e) => main.on(e, queue));
    main.on("moveend", sync);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      events.forEach((e) => main.off(e, queue));
      main.off("moveend", sync);
    };
  }, [api]);

  useEffect(() => setAlt(api, theme), [api, theme]);
  useEffect(() => {
    if (!api) return;
    const onSwitch = (e: Event) => {
      setAlt(api, (e as CustomEvent<ThemeSwitchDetail>).detail.theme);
    };
    window.addEventListener("theme:switch", onSwitch);
    return () => window.removeEventListener("theme:switch", onSwitch);
  }, [api]);

  useEffect(() => {
    if (!api) return;
    const check = () => setHouseZoom(api.map.getZoom() >= HOUSE_CLICK_ZOOM);
    check();
    api.map.on("zoomend", check);
    return () => {
      api.map.off("zoomend", check);
    };
  }, [api]);

  useEffect(() => {
    if (!api) return;
    const { gl, map, alt, base, ui } = api;
    const polygons = districts.flatMap((d) => {
      const shape = shapes[d.id];
      if (!shape) return [];
      const chosen = focus === d.id;
      return shape.parts.flatMap((coordinates) => {
        const other = alt
          ? [new gl.Polygon(alt, { coordinates, ...districtLook(d.color, otherTheme(base), chosen, focus !== undefined), interactive: false })]
          : [];
        const p = new gl.Polygon(map, {
          coordinates,
          ...districtLook(d.color, base, chosen, focus !== undefined),
          interactive: !houseZoom,
        });
        p.on("mouseover", (e) => ui.district(d.id, e.point));
        p.on("mousemove", (e) => ui.district(d.id, e.point));
        p.on("mouseout", () => ui.district(null));
        p.on("click", (e) => ui.click(e.lngLat, undefined, () => ui.go(districtHref(d.id))));
        return [p, ...other];
      });
    });
    ui.restyle();
    return () => {
      polygons.forEach((p) => p.destroy());
      ui.district(null);
    };
  }, [api, districts, shapes, focus, houseZoom]);

  useEffect(() => {
    api?.map.setPadding(insets, { duration: 300 });
    api?.alt?.setPadding(insets, { duration: 300 });
    api?.map.setControlsLayoutPadding(insets);
  }, [api, insets]);

  useEffect(() => {
    if (!api) return;
    const { map } = api;
    const pitch = PITCH[scene.level];
    if (scene.level === "city") return fly(map, ...startView(), pitch);
    if (scene.level === "district") {
      const shape = scene.districtId ? latest.current.shapes[scene.districtId] : undefined;
      if (!shape) return;
      map.fitBounds(shape.frame, { padding: FRAME_PAD, animation: { duration: FIT_MS, easing: EASING } });
      map.setPitch(pitch, { duration: FIT_MS, easing: EASING });
      return;
    }
    if (!scene.buildingId && scene.buildings && scene.buildings.length > 1) {
      const lngs = scene.buildings.map((b) => b.lng);
      const lats = scene.buildings.map((b) => b.lat);
      map.fitBounds(
        { southWest: [Math.min(...lngs), Math.min(...lats)], northEast: [Math.max(...lngs), Math.max(...lats)] },
        { padding: COMPARE_PAD, maxZoom: ZOOM.complex, animation: { duration: FIT_MS, easing: EASING } },
      );
      map.setPitch(PITCH.complex, { duration: FIT_MS, easing: EASING });
      return;
    }
    const target =
      scene.focus ??
      (scene.level === "complex"
        ? latest.current.complexes.find((c) => c.id === scene.complexId)
        : scene.buildings?.find((b) => b.id === scene.buildingId));
    if (target) fly(map, [target.lng, target.lat], ZOOM[scene.level], pitch);
  }, [api, scene]);

  useEffect(() => {
    if (!api || scene.level !== "house") return;
    const house = scene.buildings?.find((b) => b.id === scene.buildingId) ?? scene.focus;
    if (!house) return;
    let live = true;
    const select = (id: string) => selectOn([api.map, api.alt], (houseSelection = [id]));
    const clicked = scene.buildingId && clickedBuilding.get(scene.buildingId);
    if (clicked) select(clicked);
    else
      buildingIdAt(house.lat, house.lng).then((id) => {
        if (live && id) select(id);
      });
    return () => {
      live = false;
      selectOn([api.map, api.alt], (houseSelection = []));
    };
  }, [api, scene]);

  return (
    <div className={cn("fixed inset-0 overflow-hidden", className)}>
      <div ref={containerRef} className="absolute inset-0" />
      {!KEY && (
        <div className="absolute inset-0 grid place-items-center bg-muted p-6 text-center">
          <p className="max-w-sm text-sm text-muted-foreground">
            Карта не загружена: нет ключа 2GIS. Впишите его в <code>NEXT_PUBLIC_2GIS_KEY</code> в файле <code>.env</code> и пересоберите
            проект. Ключ бесплатно выдают на{" "}
            <a href="https://platform.2gis.ru" target="_blank" rel="noopener noreferrer" className="underline">
              platform.2gis.ru
            </a>
            .
          </p>
        </div>
      )}
      {api && (
        <Markers
          api={api}
          districts={districts}
          complexes={complexes}
          issues={issues}
          works={works}
          shapes={shapes}
          scene={scene}
          layers={layers}
        />
      )}
      <MapTip />
    </div>
  );
}

function Marker({
  api,
  at,
  z,
  interactive = true,
  maxZoom,
  children,
}: {
  api: Api;
  at: { lat: number; lng: number };
  z: number;
  interactive?: boolean;
  maxZoom?: number;
  children: React.ReactNode;
}) {
  const [el] = useState(() => document.createElement("div"));
  const { lat, lng } = at;
  useLayoutEffect(() => {
    const host = document.createElement("div");
    host.append(el);
    const marker = new api.gl.HtmlMarker(api.map, { coordinates: [lng, lat], html: host, zIndex: z, interactive, maxZoom });
    return () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return marker.destroy();
      host.replaceChildren(...[...el.childNodes].map((n) => n.cloneNode(true)));
      host.style.pointerEvents = "none";
      const target = (host.firstElementChild?.firstElementChild ?? host.firstElementChild ?? host) as HTMLElement;
      target.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(0.5)" }], {
        duration: 200,
        easing: "ease-in",
        fill: "forwards",
      }).finished.finally(() => marker.destroy());
    };
  }, [api, el, lat, lng, z, interactive, maxZoom]);
  return createPortal(<div className="-translate-x-1/2 -translate-y-1/2">{children}</div>, el);
}

function Pin({
  api,
  at,
  z,
  label,
  tip,
  onClick,
  className,
  children,
}: {
  api: Api;
  at: { lat: number; lng: number };
  z: number;
  label: string;
  tip?: TipTarget;
  onClick: (el: HTMLElement) => void;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <Marker api={api} at={at} z={z}>
      <button
        type="button"
        aria-label={label}
        className={cn("block cursor-pointer animate-in fade-in zoom-in-50 duration-300 ease-out", className)}
        onMouseEnter={tip && ((e) => api.ui.marker(tip, e.currentTarget))}
        onMouseLeave={tip && (() => api.ui.marker(null))}
        onClick={(e) => onClick(e.currentTarget)}
      >
        {children}
      </button>
    </Marker>
  );
}

const mean = (items: { lat: number; lng: number }[]) => ({
  lat: items.reduce((s, i) => s + i.lat, 0) / items.length,
  lng: items.reduce((s, i) => s + i.lng, 0) / items.length,
});

const heatSize = (count: number) => Math.min(28 + 14 * Math.sqrt(count), 110);

const Markers = memo(function Markers({
  api,
  districts,
  complexes,
  issues,
  works,
  shapes,
  scene,
  layers,
}: {
  api: Api;
  districts: DistrictWithCountsDTO[];
  complexes: MapComplexDTO[];
  issues: MapIssueDTO[];
  works: CityWorkDTO[];
  shapes: Record<string, DistrictShape>;
  scene: MapScene;
  layers: MapLayers;
}) {
  const focusShape = scene.level !== "city" && scene.districtId ? shapes[scene.districtId] : undefined;
  const districtComplexes = useMemo(
    () => (focusShape ? complexes.filter((c) => insideDistrict(focusShape, c)) : []),
    [complexes, focusShape],
  );
  const stormIssues = useMemo(() => (layers.storm ? issues.filter((i) => isStormIssue(i)) : []), [issues, layers.storm]);
  const heat = useMemo(() => (layers.heat ? heatGrid(issues) : []), [issues, layers.heat]);
  const districtIssues = useMemo(
    () => (focusShape ? issues.filter((i) => insideDistrict(focusShape, i) && !stormIssues.includes(i)) : []),
    [issues, focusShape, stormIssues],
  );

  const [unsafe, setUnsafe] = useState<UnsafeHouseDTO[]>([]);
  const wantUnsafe = layers.unsafe && !unsafe.length;
  useEffect(() => {
    if (!wantUnsafe) return;
    fetch("/api/houses/unsafe")
      .then((r) => (r.ok ? (r.json() as Promise<UnsafeHouseDTO[]>) : []))
      .then(setUnsafe)
      .catch(() => {});
  }, [wantUnsafe]);

  const [clusters, setClusters] = useState<MapIssueDTO[][]>([]);
  useEffect(() => {
    const update = () => setClusters(clusterByDistance(districtIssues, (i) => api.map.project([i.lng, i.lat]), CLUSTER_PX));
    update();
    api.map.on("moveend", update);
    return () => {
      api.map.off("moveend", update);
    };
  }, [api, districtIssues]);

  const [now] = useState(Date.now);
  const liveWorks = useMemo(() => {
    if (!focusShape) return [];
    return works.flatMap((w) =>
      w.lat !== null &&
      w.lng !== null &&
      (!w.endDate || vlDay(w.endDate) >= vlDay(now)) &&
      insideDistrict(focusShape, { lat: w.lat, lng: w.lng })
        ? [{ ...w, lat: w.lat, lng: w.lng }]
        : [],
    );
  }, [works, focusShape, now]);

  return (
    <>
      {districts.map((d) => {
        const shape = shapes[d.id];
        if (!shape) return null;
        return (
          <Marker key={`label-${d.id}`} api={api} at={{ lng: shape.label[0], lat: shape.label[1] }} z={0} interactive={false} maxZoom={14}>
            <span className="block text-sm font-semibold whitespace-nowrap text-white [text-shadow:0_0_2px_rgb(0_0_0/0.7),0_0_6px_rgb(0_0_0/0.5)]">
              {d.name}
            </span>
          </Marker>
        );
      })}

      {heat.map((c) => (
        <Marker key={`heat-${c.lat}-${c.lng}`} api={api} at={c} z={0} interactive={false}>
          <span
            className="pointer-events-none block rounded-full bg-coral blur-md animate-in fade-in duration-300"
            style={{ width: heatSize(c.count), height: heatSize(c.count), opacity: Math.min(0.2 + 0.08 * c.count, 0.6) }}
          />
        </Marker>
      ))}

      {layers.complexes &&
        districtComplexes.map((c) => (
          <Pin
            key={`complex-${c.id}`}
            api={api}
            at={c}
            z={1}
            label={c.name}
            tip={{ kind: "complex", complex: c }}
            onClick={() => api.ui.go(complexHref(c.districtId, c.id))}
            className="grid size-8 place-items-center rounded-full bg-card text-foreground shadow-md ring-1 ring-border"
          >
            <Building2 className="size-4" />
          </Pin>
        ))}

      {layers.works &&
        liveWorks.map((w) => (
          <Pin
            key={`work-${w.id}`}
            api={api}
            at={w}
            z={4}
            label={w.title}
            tip={{ kind: "work", work: w }}
            onClick={() => api.ui.go(workHref(w.id))}
            className="grid size-7 place-items-center rounded-full bg-work text-foreground shadow-md ring-2 ring-card dark:text-background"
          >
            <Construction className="size-4" />
          </Pin>
        ))}

      {layers.issues &&
        clusters.map((group) => {
          const [first] = group;
          if (group.length === 1) {
            const target: TipTarget = { kind: "issue", issue: first };
            return (
              <Pin
                key={`issue-${first.id}`}
                api={api}
                at={first}
                z={3}
                label={first.title}
                tip={target}
                onClick={() => api.ui.go(issueHref(first.id))}
                className="p-1.5"
              >
                <span className="block size-3 rounded-full bg-coral shadow ring-2 ring-card" />
              </Pin>
            );
          }
          const center = mean(group);
          return (
            <Pin
              key={`cluster-${first.id}-${group.length}`}
              api={api}
              at={center}
              z={3}
              label={`Проблем: ${group.length}`}
              tip={{ kind: "cluster", issues: group }}
              onClick={() => {
                api.map.setCenter([center.lng, center.lat], { duration: FLY_MS, easing: EASING });
                api.map.setZoom(Math.min(api.map.getZoom() + 2, 18), { duration: FLY_MS, easing: EASING, useHeightForAnimation: true });
              }}
              className="grid h-7 min-w-7 place-items-center rounded-full bg-coral px-1.5 text-xs font-semibold text-white shadow-md ring-2 ring-card"
            >
              {group.length}
            </Pin>
          );
        })}

      {stormIssues.map((i) => (
        <Pin
          key={`storm-${i.id}`}
          api={api}
          at={i}
          z={3}
          label={i.title}
          tip={{ kind: "issue", issue: i }}
          onClick={() => api.ui.go(issueHref(i.id))}
          className="relative grid size-7 place-items-center"
        >
          <span className="absolute inset-0 rounded-full bg-coral/40 motion-safe:animate-ping" />
          <span className="relative block size-4 rounded-full bg-coral shadow ring-2 ring-card" />
        </Pin>
      ))}

      {layers.unsafe &&
        unsafe.map((h) => (
          <Pin
            key={`unsafe-${h.id}`}
            api={api}
            at={h}
            z={2}
            label={`${h.condition === "Аварийный" ? "Аварийный" : "Ветхий"} дом: ${h.address}`}
            tip={{ kind: "unsafe", house: h }}
            onClick={() => api.ui.go(houseHref(h.id))}
            className={cn(
              "grid size-6 place-items-center rounded-md shadow-md ring-2 ring-card",
              h.condition === "Аварийный" ? "bg-foreground text-background" : "bg-card text-foreground",
            )}
          >
            <House className="size-3.5" />
          </Pin>
        ))}

      {scene.buildings?.map((b) => (
        <Pin
          key={`house-${b.id}`}
          api={api}
          at={b}
          z={5}
          label="Дом"
          onClick={() => api.ui.go(houseHref(b.id))}
          className="p-1"
        >
          <span
            className={cn(
              "block rounded-full bg-foreground ring-2 ring-card transition-[width,height]",
              b.id === scene.buildingId ? "size-4" : "size-2.5",
            )}
          />
        </Pin>
      ))}
    </>
  );
});
