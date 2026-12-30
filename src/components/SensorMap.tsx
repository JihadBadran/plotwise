"use client";

import type { Feature, Point, Polygon } from "geojson";
import type { Map as MlMap, MapMouseEvent } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { createAreasDraw, type AreaId, type AreaItem, type AreasDraw } from "@/components/map/areaDraw";
import { Choice } from "@/components/Choice";
import { Notice } from "@/components/Notice";
import { Button } from "@/components/motion/button/base";
import { LegendItem, MapPanel } from "@/components/map/MapPanel";
import { addSources, createMap, EMPTY, setSource, showPopup } from "@/components/map/createMap";
import { MAP_COLOURS } from "@/components/map/darkStyle";
import { fetchJson } from "@/lib/fetchJson";
import type { DrawnArea } from "@/lib/geojson";
import { areaKm2, centre, countInside, isSelfCrossing, searchCircle } from "@/lib/geo";
import type { AskSelection } from "@/lib/rag/schema";
import type { SensorFeatureCollection, SensorProperties } from "@/lib/sensors/schema";

const RADII_M = [1000, 2000, 5000];
const MAX_AREAS = 5; // also the limit in AskSelectionSchema

type Tool = "radius" | "areas";

/** What the assistant is sent with a question, and how the page describes it. */
export interface MapSelection {
  request: AskSelection;
  summary: string;
}

interface AreaRow {
  id: AreaId;
  label: string;
  area: Polygon;
  km2: number;
  selfCrossing: boolean;
  /** Instant Turf count, shown until PostGIS answers. */
  inside: number;
  /** From PostGIS. Null while the area is being reshaped or the search is running. */
  sensors: SensorProperties[] | null;
}
interface Near {
  centre: [number, number];
  radiusM: number;
  sensors: SensorProperties[];
}
interface Draft {
  km2: number;
  inside: number;
}

const sameShape = (a: Polygon, b: Polygon) => JSON.stringify(a.coordinates) === JSON.stringify(b.coordinates);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function SensorMap({ onSelection }: { onSelection(selection: MapSelection | null): void }) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const drawRef = useRef<AreasDraw | null>(null);
  const sensorsRef = useRef<SensorFeatureCollection>({ type: "FeatureCollection", features: [] });
  const centreRef = useRef<[number, number] | null>(null);
  const radiusRef = useRef(2000);
  const toolRef = useRef<Tool>("radius");
  // Only the newest search may update the page, so a slow reply cannot
  // overwrite the result of a later click or edit.
  const requestRef = useRef(0);

  const [tool, setTool] = useState<Tool>("radius");
  const [radius, setRadius] = useState(2000);
  const [near, setNear] = useState<Near | null>(null);
  const [areas, setAreas] = useState<AreaRow[]>([]);
  const [drawing, setDrawing] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);

  function searchAround(lng: number, lat: number, radiusM: number) {
    centreRef.current = [lng, lat];
    setSource(mapRef.current, "search-area", searchCircle(lng, lat, radiusM));
    const id = ++requestRef.current;
    fetchJson<SensorFeatureCollection>(`/api/sensors/nearby?lng=${lng}&lat=${lat}&radius_m=${radiusM}`)
      .then((fc) => {
        if (id !== requestRef.current) return;
        setSource(mapRef.current, "nearby", fc);
        setNear({ centre: [lng, lat], radiusM, sensors: fc.features.map((f) => f.properties) });
        setError(null);
      })
      .catch((err: Error) => {
        if (id !== requestRef.current) return;
        setSource(mapRef.current, "nearby", EMPTY);
        setNear(null);
        setError(`Search failed: ${err.message}`);
      });
  }

  /** Keep the list in step with the map. Runs on every pointer move, so it reuses unchanged rows. */
  function syncAreas(items: AreaItem[], unfinished: Polygon | null) {
    setDraft(unfinished && { km2: areaKm2(unfinished), inside: countInside(sensorsRef.current, unfinished) });
    setAreas((prev) => {
      const next = items.map(({ id, area }, i): AreaRow => {
        const label = `Area ${i + 1}`;
        const old = prev.find((row) => row.id === id);
        if (old && sameShape(old.area, area)) return old.label === label ? old : { ...old, label };
        return {
          id,
          label,
          area,
          km2: areaKm2(area),
          selfCrossing: isSelfCrossing(area),
          inside: countInside(sensorsRef.current, area),
          sensors: null,
        };
      });
      return next.length === prev.length && next.every((row, i) => row === prev[i]) ? prev : next;
    });
  }

  /** Ask PostGIS which sensors are in each finished area. */
  async function searchAreas(items: AreaItem[]) {
    const id = ++requestRef.current;
    const valid = items.filter((item) => !isSelfCrossing(item.area));
    try {
      const found = await Promise.all(
        valid.map((item) => fetchJson<SensorFeatureCollection>("/api/sensors/within", { area: item.area })),
      );
      if (id !== requestRef.current) return;
      setAreas((prev) =>
        prev.map((row) => {
          const i = valid.findIndex((item) => item.id === row.id && sameShape(item.area, row.area));
          return i < 0 ? row : { ...row, sensors: found[i]!.features.map((f) => f.properties) };
        }),
      );
      // A sensor in two overlapping areas is highlighted once.
      const features = new Map(found.flatMap((fc) => fc.features).map((f) => [f.properties.id, f]));
      setSource(mapRef.current, "nearby", { type: "FeatureCollection", features: [...features.values()] });
      setError(null);
    } catch (err) {
      if (id === requestRef.current) setError(`Search failed: ${(err as Error).message}`);
    }
  }

  function chooseTool(next: Tool) {
    if (!drawRef.current) return;
    requestRef.current++;
    centreRef.current = null;
    setSource(mapRef.current, "search-area", EMPTY);
    setSource(mapRef.current, "nearby", EMPTY);
    setNear(null);
    setAreas([]);
    setDraft(null);
    setError(null);
    drawRef.current.clear();
    if (next === "areas") drawRef.current.add();
    setDrawing(next === "areas");
    toolRef.current = next;
    setTool(next);
  }

  function addArea() {
    drawRef.current?.add();
    setDrawing(true);
  }

  function stopDrawing() {
    drawRef.current?.idle();
    setDrawing(false);
    setDraft(null);
  }

  useEffect(() => {
    if (!container.current) return;
    const map = createMap(container.current, { center: [-1.62, 53.76], zoom: 9.6 });
    mapRef.current = map;

    map.on("load", async () => {
      addSources(map, ["search-area", "nearby", "sensors", "area-labels"]);
      map.addLayer({
        id: "search-area-fill",
        type: "fill",
        source: "search-area",
        paint: { "fill-color": "#ffffff", "fill-opacity": 0.08 },
      });
      map.addLayer({
        id: "search-area-line",
        type: "line",
        source: "search-area",
        paint: { "line-color": "#ffffff", "line-width": 1.5, "line-dasharray": [2, 2] },
      });
      map.addLayer({
        id: "nearby-halo",
        type: "circle",
        source: "nearby",
        paint: { "circle-radius": 13, "circle-color": "#ffffff", "circle-opacity": 0.3 },
      });
      map.addLayer({
        id: "sensors",
        type: "circle",
        source: "sensors",
        paint: {
          "circle-radius": 7,
          "circle-stroke-width": 2,
          "circle-stroke-color": MAP_COLOURS.halo,
          // Bands follow the PM2.5 alert thresholds in the corpus (35 / 55 µg/m³).
          "circle-color": [
            "case",
            ["==", ["get", "pm25Mean24h"], null],
            MAP_COLOURS.muted,
            ["step", ["get", "pm25Mean24h"], MAP_COLOURS.highlight, 35, MAP_COLOURS.point, 55, MAP_COLOURS.danger],
          ],
        },
      });
      // The same names the assistant is given, so an answer can be matched to the map.
      map.addLayer({
        id: "area-labels",
        type: "symbol",
        source: "area-labels",
        layout: { "text-field": ["get", "label"], "text-font": ["Noto Sans Regular"], "text-size": 13, "text-allow-overlap": true },
        paint: { "text-color": "#ffffff", "text-halo-color": "#000000", "text-halo-width": 1.5 },
      });

      drawRef.current = createAreasDraw(map, {
        change: syncAreas,
        finish(items) {
          setDrawing(false);
          syncAreas(items, null);
          void searchAreas(items);
        },
      });

      try {
        sensorsRef.current = await fetchJson<SensorFeatureCollection>("/api/sensors");
        setSource(map, "sensors", sensorsRef.current);
      } catch (err) {
        setError(`Could not load sensors: ${(err as Error).message}`);
      }
    });

    map.on("click", (e: MapMouseEvent) => {
      if (toolRef.current !== "radius" || !map.getLayer("sensors")) return;
      const hit = map.queryRenderedFeatures(e.point, { layers: ["sensors"] })[0];
      if (hit && hit.geometry.type === "Point") {
        const p = hit.properties as Record<string, string | number | null>;
        const pm =
          p.pm25Mean24h == null || p.pm25Mean24h === "null"
            ? "no recent data"
            : `PM2.5 24 h mean ${p.pm25Mean24h} µg/m³`;
        showPopup(
          map,
          hit.geometry.coordinates as [number, number],
          `${p.name} (${p.code})`,
          `${p.model} · ${p.status} · ${pm}`,
        );
        return;
      }
      searchAround(e.lngLat.lng, e.lngLat.lat, radiusRef.current);
    });
    map.on("mouseenter", "sensors", () => (map.getCanvas().style.cursor = "pointer"));
    map.on("mouseleave", "sensors", () => (map.getCanvas().style.cursor = ""));

    return () => {
      drawRef.current?.destroy();
      drawRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // Map is created once; its handlers read live values through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const labels: Feature<Point>[] = areas.map((row) => ({
      type: "Feature",
      properties: { label: row.label },
      geometry: { type: "Point", coordinates: centre(row.area) },
    }));
    setSource(mapRef.current, "area-labels", { type: "FeatureCollection", features: labels });
  }, [areas]);

  // Tell the assistant what is selected. Nothing is sent while a search is
  // still running, so a question never goes out with half a selection.
  useEffect(() => {
    if (tool === "radius") {
      if (!near) return onSelection(null);
      const [lng, lat] = near.centre;
      return onSelection({
        request: { near: { lng, lat, radiusM: near.radiusM } },
        summary: `${plural(near.sensors.length, "sensor")} within ${near.radiusM / 1000} km of the point on the map`,
      });
    }
    const usable = areas.filter((row) => !row.selfCrossing);
    if (usable.length === 0 || usable.some((row) => row.sensors === null)) return onSelection(null);
    const sensors = new Set(usable.flatMap((row) => row.sensors!.map((s) => s.id)));
    onSelection({
      request: { areas: usable.map((row) => ({ label: row.label, area: row.area as DrawnArea })) },
      summary: `${plural(usable.length, "drawn area")} with ${plural(sensors.size, "sensor")}`,
    });
  }, [tool, near, areas, onSelection]);

  function changeRadius(next: number) {
    setRadius(next);
    radiusRef.current = next;
    if (centreRef.current) searchAround(...centreRef.current, next);
  }

  return (
    <>
      {/* Sized explicitly: MapLibre's CSS sets position: relative on this element. */}
      <div ref={container} className="h-full w-full" />
      <MapPanel label="Sensor search">
        <h2 className="font-semibold">Find sensors</h2>
        <div className="mt-2">
          <Choice
            label="Search tool"
            value={tool}
            options={[
              { value: "radius", label: "Near a point" },
              { value: "areas", label: "Draw areas" },
            ]}
            onChange={chooseTool}
          />
        </div>

        {tool === "radius" && (
          <>
            <p className="my-2 text-muted-foreground">Click the map to list sensors within the radius.</p>
            <Choice
              label="Search radius"
              value={String(radius)}
              options={RADII_M.map((r) => ({ value: String(r), label: `${r / 1000} km` }))}
              onChange={(r) => changeRadius(Number(r))}
            />
          </>
        )}

        {tool === "areas" && (
          <>
            <p className="my-2 text-muted-foreground">
              {drawing
                ? "Click to add corners. Click the first corner or press Enter to finish."
                : "Click an area to reshape or move it."}
            </p>
            {drawing ? (
              areas.length > 0 && <Button variant="outline" size="sm" onClick={stopDrawing}>Cancel drawing</Button>
            ) : (
              <Button variant="outline" size="sm" disabled={areas.length >= MAX_AREAS} onClick={addArea}>
                {areas.length === 0 ? "Draw an area" : areas.length >= MAX_AREAS ? `${MAX_AREAS} areas at most` : "Add another area"}
              </Button>
            )}
            {draft && (
              <p className="mt-2 tabular-nums" aria-live="polite">
                New area: {draft.km2.toFixed(2)} km², {plural(draft.inside, "sensor")} inside
              </p>
            )}
          </>
        )}

        {tool === "areas" && areas.length > 0 && (
          <ul className="mt-3 space-y-3 border-t border-border-strong pt-3">
            {areas.map((row) => (
              <li key={String(row.id)}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium">{row.label}</div>
                    <div className="tabular-nums text-muted-foreground">
                      {row.km2.toFixed(2)} km² · {plural(row.sensors?.length ?? row.inside, "sensor")}
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" aria-label={`Delete ${row.label}`} onClick={() => drawRef.current?.remove(row.id)}>
                    Delete
                  </Button>
                </div>
                {row.selfCrossing && (
                  <Notice variant="warning">The outline crosses itself. Move a corner to fix it.</Notice>
                )}
                {row.sensors && row.sensors.length > 0 && (
                  <ul className="mt-1 space-y-0.5">
                    {row.sensors.map((s) => (
                      <li key={s.id} className="flex justify-between gap-2">
                        <span className="truncate">{s.name}</span>
                        <span className="shrink-0 text-muted-foreground">{s.model}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}

        {tool === "radius" && near && (
          <div className="mt-3 border-t border-border-strong pt-3">
            <div className="font-medium">
              {near.sensors.length} within {near.radiusM / 1000} km
            </div>
            <ul className="mt-1 space-y-1">
              {near.sensors.map((s) => (
                <li key={s.id} className="flex justify-between gap-2">
                  <span className="truncate">{s.name}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{s.distanceM} m</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {error && <div className="mt-3"><Notice variant="destructive">{error}</Notice></div>}
        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-border-strong pt-3 text-xs text-muted-foreground">
          <LegendItem colour={MAP_COLOURS.highlight} label="≤ 35" />
          <LegendItem colour={MAP_COLOURS.point} label="35–55" />
          <LegendItem colour={MAP_COLOURS.danger} label="> 55" />
          <LegendItem colour={MAP_COLOURS.muted} label="no data" />
          <span className="w-full">PM2.5 24 h mean, µg/m³</span>
        </div>
      </MapPanel>
    </>
  );
}
