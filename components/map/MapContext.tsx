"use client";

import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { CityWorkDTO, DistrictWithCountsDTO, IssueDTO, MapComplexDTO, MapIssueDTO } from "@/lib/types";
import { featureParts, type DistrictGeo, type DistrictPlace, type DistrictShape } from "./shapes";

interface MapData {
  districts: DistrictWithCountsDTO[];
  complexes: MapComplexDTO[];
  issues: MapIssueDTO[];
  works: CityWorkDTO[];
  places: Record<string, DistrictPlace>;
}

export type MapLevel = "city" | "district" | "complex" | "house";

export interface MapScene {
  level: MapLevel;
  districtId?: string;
  complexId?: string;
  buildingId?: string;
  buildings?: { id: string; lat: number; lng: number }[];
  focus?: { lat: number; lng: number };
}

export interface MapLayers {
  complexes: boolean;
  issues: boolean;
  works: boolean;
  heat: boolean;
  storm: boolean;
  unsafe: boolean;
}

interface MapInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

interface MapContextValue {
  districts: DistrictWithCountsDTO[];
  complexes: MapComplexDTO[];
  works: CityWorkDTO[];
  issues: MapIssueDTO[];
  shapes: Record<string, DistrictShape>;
  scene: MapScene;
  setScene: (scene: MapScene) => void;
  layers: MapLayers;
  setLayers: React.Dispatch<React.SetStateAction<MapLayers>>;
  insets: MapInsets;
  setInsets: (override: Partial<MapInsets>) => void;
}

const MapContext = createContext<MapContextValue | null>(null);

const PANEL = 384;
const DESKTOP = 768;

const subscribeResize = (cb: () => void) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};
const viewportSnapshot = () => `${innerWidth}x${innerHeight}`;

function defaultInsets(viewport: string): MapInsets {
  if (!viewport) return { top: 0, right: 0, bottom: 0, left: 0 };
  const [w, h] = viewport.split("x").map(Number);
  return w >= DESKTOP
    ? { top: 0, right: 0, bottom: 40, left: PANEL + 32 }
    : { top: 0, right: 0, bottom: Math.round(h / 2), left: 0 };
}

const isOpen = (i: MapIssueDTO) => i.status !== "resolved";

export function MapProvider({ data, children }: { data: MapData; children: React.ReactNode }) {
  const [issues, setIssues] = useState(data.issues);
  const [scene, setScene] = useState<MapScene>({ level: "city" });
  const [layers, setLayers] = useState<MapLayers>({ complexes: true, issues: true, works: true, heat: false, storm: false, unsafe: false });
  const [override, setInsets] = useState<Partial<MapInsets>>({});
  const viewport = useSyncExternalStore(subscribeResize, viewportSnapshot, () => "");

  useEffect(() => {
    const refetch = async () => {
      const res = await fetch("/api/issues");
      if (res.ok) setIssues(((await res.json()) as IssueDTO[]).filter(isOpen));
    };
    window.addEventListener("issues:changed", refetch);
    return () => window.removeEventListener("issues:changed", refetch);
  }, []);

  const [geo, setGeo] = useState<DistrictGeo | null>(null);
  useEffect(() => {
    fetch("/geo/districts.geojson")
      .then((r) => (r.ok ? (r.json() as Promise<DistrictGeo>) : null))
      .then(setGeo)
      .catch(() => {});
  }, []);
  const shapes = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(data.places).map(([id, place]) => {
          const feature = geo?.features.find((f) => f.properties.id === id);
          return [id, { ...place, feature, parts: feature ? featureParts(feature) : [] }];
        }),
      ),
    [data.places, geo],
  );
  const insets = useMemo(() => ({ ...defaultInsets(viewport), ...override }), [viewport, override]);

  const value = useMemo<MapContextValue>(
    () => ({
      districts: data.districts,
      complexes: data.complexes,
      works: data.works,
      issues,
      shapes,
      scene,
      setScene,
      layers,
      setLayers,
      insets,
      setInsets,
    }),
    [data.districts, data.complexes, data.works, issues, shapes, scene, layers, insets],
  );
  return <MapContext.Provider value={value}>{children}</MapContext.Provider>;
}

export function useMap() {
  const ctx = useContext(MapContext);
  if (!ctx) throw new Error("useMap() outside <MapProvider>");
  return ctx;
}

export function useMapScene(scene: MapScene) {
  const { setScene } = useMap();
  const key = JSON.stringify(scene);
  useEffect(() => setScene(JSON.parse(key) as MapScene), [key, setScene]);
}
