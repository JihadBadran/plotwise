"use client";

import type { FeatureCollection } from "geojson";
import type { FilterSpecification, Map as MlMap } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { Choice } from "@/components/Choice";
import { Notice } from "@/components/Notice";
import { MapPanel } from "@/components/map/MapPanel";
import { addSources, createMap, EMPTY, setSource } from "@/components/map/createMap";
import { MAP_COLOURS } from "@/components/map/darkStyle";
import { fetchJson } from "@/lib/fetchJson";
import { searchCircle } from "@/lib/geo";
import type { PlannerSetup, PlanResult } from "@/lib/planner/schema";

const RADII_M = [0, 1000, 2000, 4000];
const isZone = (code: string | null): FilterSpecification => ["==", ["get", "code"], code ?? ""];

export function PlannerMap(props: {
  setup: PlannerSetup | null;
  plan: PlanResult | null;
  selected: string | null;
  onSelect(code: string | null): void;
}) {
  const { setup, plan, selected } = props;
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const onSelectRef = useRef(props.onSelect);
  onSelectRef.current = props.onSelect;
  const [ready, setReady] = useState(false);
  const [radius, setRadius] = useState(0);
  const [near, setNear] = useState<{ count: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!container.current) return;
    const map = createMap(container.current, { center: [-1.537, 53.799], zoom: 11.3 });
    mapRef.current = map;
    map.on("load", () => {
      addSources(map, ["zones", "orders", "depot-area", "depot"]);
      map.addLayer({
        id: "zones",
        type: "fill",
        source: "zones",
        paint: {
          "fill-color": ["interpolate", ["linear"], ["get", "riders"], 0, "#1a0f05", 3, "#9a4f0c", 6, "#f58a1f"],
          "fill-opacity": 0.5,
        },
      });
      map.addLayer({ id: "zone-lines", type: "line", source: "zones", paint: { "line-color": "#d4d4d4", "line-width": 1 } });
      map.addLayer({ id: "zone-selected", type: "line", source: "zones", filter: isZone(null), paint: { "line-color": "#ffffff", "line-width": 4 } });
      map.addLayer({ id: "orders", type: "circle", source: "orders", paint: { "circle-radius": 2, "circle-color": "#ffffff", "circle-opacity": 0.75 } });
      map.addLayer({ id: "depot-area", type: "line", source: "depot-area", paint: { "line-color": MAP_COLOURS.highlight, "line-width": 2, "line-dasharray": [2, 2] } });
      map.addLayer({ id: "depot", type: "circle", source: "depot", paint: { "circle-radius": 8, "circle-color": MAP_COLOURS.highlight, "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 } });
      setReady(true);
    });
    map.on("click", "zones", (e) => onSelectRef.current((e.features?.[0]?.properties.code as string) ?? null));
    map.on("mouseenter", "zones", () => (map.getCanvas().style.cursor = "pointer"));
    map.on("mouseleave", "zones", () => (map.getCanvas().style.cursor = ""));
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready || !setup) return;
    const riders = new Map(plan?.zones.map((z) => [z.code, z.riders]));
    setSource(mapRef.current, "zones", {
      ...setup.zones,
      features: setup.zones.features.map((f) => ({
        ...f,
        properties: { ...f.properties, riders: riders.get(f.properties.code) ?? 0 },
      })),
    } as FeatureCollection);
  }, [ready, setup, plan]);

  useEffect(() => {
    if (!ready || !setup) return;
    setSource(mapRef.current, "orders", setup.orders as FeatureCollection);
    setSource(mapRef.current, "depot", { type: "Feature", properties: {}, geometry: setup.depot.geometry });
  }, [ready, setup]);

  useEffect(() => {
    if (ready) mapRef.current?.setFilter("zone-selected", isZone(selected));
  }, [ready, selected]);

  useEffect(() => {
    if (!ready || !setup) return;
    setNear(null);
    setError(null);
    if (radius === 0) return setSource(mapRef.current, "depot-area", EMPTY);
    const [lng, lat] = setup.depot.geometry.coordinates;
    setSource(mapRef.current, "depot-area", searchCircle(lng, lat, radius));
    let stale = false;
    fetchJson<{ count: number; total: number }>(`/api/planner/depot-orders?radius_m=${radius}`)
      .then((r) => !stale && setNear(r))
      .catch((err: Error) => !stale && setError(err.message));
    return () => {
      stale = true;
    };
  }, [ready, setup, radius]);

  return (
    <>
      <div ref={container} className="h-full w-full" />
      <MapPanel label="Orders near the depot">
        <h2 className="font-semibold">Orders near the depot</h2>
        <div className="mt-2">
          <Choice
            label="Distance from the depot"
            value={String(radius)}
            options={RADII_M.map((r) => ({ value: String(r), label: r === 0 ? "Off" : `${r / 1000} km` }))}
            onChange={(r) => setRadius(Number(r))}
          />
        </div>
        {near && <p className="mt-2">{near.count} of {near.total} sample orders within {radius / 1000} km</p>}
        {error && <div className="mt-2"><Notice variant="destructive">{error}</Notice></div>}
        <p className="mt-2 text-xs text-muted-foreground">Brighter zones need more riders. Blue dot: {setup?.depot.name ?? "depot"}.</p>
      </MapPanel>
    </>
  );
}
