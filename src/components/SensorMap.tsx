"use client";

import type { Polygon } from "geojson";
import type { Map as MlMap, MapMouseEvent } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { createAreaDraw, type AreaDraw } from "@/components/map/areaDraw";
import { Choice } from "@/components/Choice";
import { Notice } from "@/components/Notice";
import { Button } from "@/components/motion/button/base";
import { LegendItem, MapPanel } from "@/components/map/MapPanel";
import { addSources, createMap, EMPTY, setSource, showPopup } from "@/components/map/createMap";
import { MAP_COLOURS } from "@/components/map/darkStyle";
import { fetchJson } from "@/lib/fetchJson";
import { areaKm2, countInside, isSelfCrossing, searchCircle } from "@/lib/geo";
import type { SensorFeatureCollection, SensorProperties } from "@/lib/sensors/schema";

const RADII_M = [1000, 2000, 5000];

type Tool = "radius" | "draw" | "edit";

interface Results {
  title: string;
  sensors: SensorProperties[];
}
interface Draft {
  km2: number;
  inside: number;
  selfCrossing: boolean;
}

export function SensorMap() {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const drawRef = useRef<AreaDraw | null>(null);
  const sensorsRef = useRef<SensorFeatureCollection>({ type: "FeatureCollection", features: [] });
  const centreRef = useRef<[number, number] | null>(null);
  const radiusRef = useRef(2000);
  const toolRef = useRef<Tool>("radius");
  // Only the newest search may update the page, so a slow reply cannot
  // overwrite the result of a later click or edit.
  const requestRef = useRef(0);

  const [tool, setTool] = useState<Tool>("radius");
  const [radius, setRadius] = useState(2000);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [results, setResults] = useState<Results | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function search(title: string, run: () => Promise<SensorFeatureCollection>) {
    const id = ++requestRef.current;
    try {
      const fc = await run();
      if (id !== requestRef.current) return;
      setSource(mapRef.current, "nearby", fc);
      setResults({ title, sensors: fc.features.map((f) => f.properties) });
      setError(null);
    } catch (err) {
      if (id !== requestRef.current) return;
      setSource(mapRef.current, "nearby", EMPTY);
      setResults(null);
      setError(`Search failed: ${(err as Error).message}`);
    }
  }

  function searchAround(lng: number, lat: number, radiusM: number) {
    centreRef.current = [lng, lat];
    setSource(mapRef.current, "search-area", searchCircle(lng, lat, radiusM));
    return search(`within ${radiusM / 1000} km`, () =>
      fetchJson(`/api/sensors/nearby?lng=${lng}&lat=${lat}&radius_m=${radiusM}`),
    );
  }

  function searchArea(area: Polygon) {
    return search("in the drawn area", () =>
      fetchJson("/api/sensors/within", { area }),
    );
  }

  function updateDraft(area: Polygon | null) {
    if (!area) return setDraft(null);
    setDraft({
      km2: areaKm2(area),
      inside: countInside(sensorsRef.current, area),
      selfCrossing: isSelfCrossing(area),
    });
  }

  function clearResults() {
    requestRef.current++;
    centreRef.current = null;
    setSource(mapRef.current, "search-area", EMPTY);
    setSource(mapRef.current, "nearby", EMPTY);
    setResults(null);
    setDraft(null);
    setError(null);
  }

  function selectTool(next: Tool) {
    toolRef.current = next;
    setTool(next);
  }

  function chooseTool(next: "radius" | "draw") {
    if (!drawRef.current) return;
    if (next === "draw") drawRef.current.begin();
    else drawRef.current.cancel();
    clearResults();
    selectTool(next);
  }

  useEffect(() => {
    if (!container.current) return;
    const map = createMap(container.current, { center: [-1.62, 53.76], zoom: 9.6 });
    mapRef.current = map;

    map.on("load", async () => {
      addSources(map, ["search-area", "nearby", "sensors"]);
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

      drawRef.current = createAreaDraw(map, {
        change: updateDraft,
        finish(area) {
          updateDraft(area);
          selectTool("edit");
          if (isSelfCrossing(area)) {
            requestRef.current++;
            setSource(map, "nearby", EMPTY);
            setResults(null);
            return;
          }
          void searchArea(area);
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
      void searchAround(e.lngLat.lng, e.lngLat.lat, radiusRef.current);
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

  function changeRadius(next: number) {
    setRadius(next);
    radiusRef.current = next;
    if (centreRef.current) void searchAround(...centreRef.current, next);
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
            value={tool === "radius" ? "radius" : "draw"}
            options={[
              { value: "radius", label: "Near a point" },
              { value: "draw", label: "Draw an area" },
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
        {tool === "draw" && (
          <p className="mt-2 text-muted-foreground">
            Click to add corners. Click the first corner or press Enter to finish.
          </p>
        )}
        {tool === "edit" && (
          <>
            <p className="my-2 text-muted-foreground">
              Drag corners to reshape, midpoints to add a corner, or the area to move it.
            </p>
            <Button variant="outline" size="sm" onClick={() => chooseTool("draw")}>
              Delete area and redraw
            </Button>
          </>
        )}

        {draft && (
          <div className="mt-3 border-t border-border-strong pt-3">
            <span className="tabular-nums">{draft.km2.toFixed(2)} km²</span>, {draft.inside}{" "}
            {draft.inside === 1 ? "sensor" : "sensors"} inside
            {tool === "edit" && draft.selfCrossing && (
              <Notice variant="warning">The outline crosses itself. Move a corner to fix it.</Notice>
            )}
          </div>
        )}
        {results && (
          <div className="mt-3 border-t border-border-strong pt-3">
            <div className="font-medium">
              {results.sensors.length} {results.title}
            </div>
            <ul className="mt-1 space-y-1">
              {results.sensors.map((s) => (
                <li key={s.id} className="flex justify-between gap-2">
                  <span className="truncate">{s.name}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {s.distanceM === undefined ? s.model : `${s.distanceM} m`}
                  </span>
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
