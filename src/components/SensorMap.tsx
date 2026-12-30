"use client";

import type { Polygon } from "geojson";
import type { Map as MlMap, MapMouseEvent } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { createAreaDraw, type AreaDraw } from "@/components/map/areaDraw";
import { addSources, createMap, EMPTY, setSource, showPopup } from "@/components/map/createMap";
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
        paint: { "fill-color": "#2563eb", "fill-opacity": 0.08 },
      });
      map.addLayer({
        id: "search-area-line",
        type: "line",
        source: "search-area",
        paint: { "line-color": "#2563eb", "line-width": 1.5, "line-dasharray": [2, 2] },
      });
      map.addLayer({
        id: "nearby-halo",
        type: "circle",
        source: "nearby",
        paint: { "circle-radius": 13, "circle-color": "#2563eb", "circle-opacity": 0.25 },
      });
      map.addLayer({
        id: "sensors",
        type: "circle",
        source: "sensors",
        paint: {
          "circle-radius": 7,
          "circle-stroke-width": 2,
          "circle-stroke-color": "#ffffff",
          // Bands follow the PM2.5 alert thresholds in the corpus (35 / 55 µg/m³).
          "circle-color": [
            "case",
            ["==", ["get", "pm25Mean24h"], null],
            "#94a3b8",
            ["step", ["get", "pm25Mean24h"], "#16a34a", 35, "#d97706", 55, "#dc2626"],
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

  const buttonClass = (active: boolean) =>
    `rounded px-2 py-1 ${active ? "bg-blue-600 text-white" : "bg-slate-100 hover:bg-slate-200"}`;

  return (
    <>
      {/* Sized explicitly: MapLibre's CSS sets position: relative on this element. */}
      <div ref={container} className="h-full w-full" />
      <div className="absolute left-3 top-3 max-h-[calc(100%-1.5rem)] w-64 overflow-auto rounded-lg bg-white/95 p-3 text-sm shadow">
        <div className="font-semibold">Find sensors</div>
        <div className="mt-2 flex gap-1" role="group" aria-label="Search tool">
          <button type="button" aria-pressed={tool === "radius"} className={buttonClass(tool === "radius")} onClick={() => chooseTool("radius")}>
            Near a point
          </button>
          <button type="button" aria-pressed={tool !== "radius"} className={buttonClass(tool !== "radius")} onClick={() => chooseTool("draw")}>
            Draw an area
          </button>
        </div>

        {tool === "radius" && (
          <>
            <p className="mt-2 text-slate-600">Click the map to list sensors within the radius.</p>
            <div className="mt-2 flex gap-1" role="group" aria-label="Search radius">
              {RADII_M.map((r) => (
                <button key={r} type="button" onClick={() => changeRadius(r)} aria-pressed={radius === r} className={buttonClass(radius === r)}>
                  {r / 1000} km
                </button>
              ))}
            </div>
          </>
        )}
        {tool === "draw" && (
          <p className="mt-2 text-slate-600">
            Click to add corners. Click the first corner or press Enter to finish.
          </p>
        )}
        {tool === "edit" && (
          <>
            <p className="mt-2 text-slate-600">
              Drag corners to reshape, midpoints to add a corner, or the area to move it.
            </p>
            <button type="button" className={`mt-2 ${buttonClass(false)}`} onClick={() => chooseTool("draw")}>
              Delete area and redraw
            </button>
          </>
        )}

        {draft && (
          <div className="mt-3 border-t border-slate-200 pt-2">
            <span className="tabular-nums">{draft.km2.toFixed(2)} km²</span>, {draft.inside}{" "}
            {draft.inside === 1 ? "sensor" : "sensors"} inside
            {tool === "edit" && draft.selfCrossing && (
              <p className="mt-1 text-amber-800">
                The outline crosses itself. Move a corner to fix it.
              </p>
            )}
          </div>
        )}
        {results && (
          <div className="mt-3 border-t border-slate-200 pt-2">
            <div className="font-medium">
              {results.sensors.length} {results.title}
            </div>
            <ul className="mt-1 space-y-1">
              {results.sensors.map((s) => (
                <li key={s.id} className="flex justify-between gap-2">
                  <span className="truncate">{s.name}</span>
                  <span className="shrink-0 tabular-nums text-slate-500">
                    {s.distanceM === undefined ? s.model : `${s.distanceM} m`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {error && <p className="mt-2 text-red-700">{error}</p>}
        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-slate-200 pt-2 text-xs text-slate-600">
          <Legend colour="#16a34a" label="≤ 35" />
          <Legend colour="#d97706" label="35–55" />
          <Legend colour="#dc2626" label="> 55" />
          <Legend colour="#94a3b8" label="no data" />
          <span className="w-full">PM2.5 24 h mean, µg/m³</span>
        </div>
      </div>
    </>
  );
}

function Legend({ colour, label }: { colour: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: colour }} />
      {label}
    </span>
  );
}
