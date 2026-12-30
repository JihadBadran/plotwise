"use client";

import type { Feature, MultiPolygon, Polygon } from "geojson";
import type { Map as MlMap, MapMouseEvent } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { createAreaDraw, type AreaDraw } from "@/components/map/areaDraw";
import { addSources, createMap, EMPTY, setSource } from "@/components/map/createMap";
import { fetchJson } from "@/lib/fetchJson";
import { areaKm2, coveredShare, isSelfCrossing, nearest } from "@/lib/geo";
import type { Coverage, StationCollection } from "@/lib/stations/schema";

type Tool = "inspect" | "draw" | "edit";
interface Draft {
  km2: number;
  share: number | null;
  selfCrossing: boolean;
}
interface Inspection {
  at: [number, number];
  name: string;
  metres: number;
  within: number | null;
}

const asFeature = (geometry: MultiPolygon): Feature => ({ type: "Feature", properties: {}, geometry });
const percent = (share: number) => `${(share * 100).toFixed(1)}%`;

export function CoverageExplorer() {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const drawRef = useRef<AreaDraw | null>(null);
  const stationsRef = useRef<StationCollection | null>(null);
  const buffersRef = useRef<{ radiusM: number; geometry: MultiPolygon } | null>(null);
  const toolRef = useRef<Tool>("inspect");
  const radiusRef = useRef(300);
  const inspectedRef = useRef<[number, number] | null>(null);
  // Only the newest reply of each kind may update the page.
  const coverageRequest = useRef(0);
  const inspectRequest = useRef(0);

  const [ready, setReady] = useState(false);
  const [tool, setTool] = useState<Tool>("inspect");
  const [radius, setRadius] = useState(300);
  const [stationCount, setStationCount] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [coverage, setCoverage] = useState<Coverage | null>(null);
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [error, setError] = useState<string | null>(null);

  function selectTool(next: Tool) {
    toolRef.current = next;
    setTool(next);
  }

  /** Instant Turf estimate, recomputed on every pointer move while drawing. */
  function updateDraft(area: Polygon | null) {
    if (!area) return setDraft(null);
    const selfCrossing = isSelfCrossing(area);
    const buffers = buffersRef.current;
    setDraft({
      km2: areaKm2(area),
      // No estimate from an outdated radius or a shape with no defined inside.
      share:
        buffers && buffers.radiusM === radiusRef.current && !selfCrossing
          ? coveredShare(area, buffers.geometry)
          : null,
      selfCrossing,
    });
  }

  function clearCoverage() {
    coverageRequest.current++;
    setCoverage(null);
    setSource(mapRef.current, "gaps", EMPTY);
    setSource(mapRef.current, "covered", EMPTY);
  }

  async function analyse(area: Polygon) {
    clearCoverage();
    if (isSelfCrossing(area)) return;
    const id = coverageRequest.current;
    try {
      const result = await fetchJson<Coverage>("/api/coverage", { area, radiusM: radiusRef.current });
      if (id !== coverageRequest.current) return;
      setCoverage(result);
      setSource(mapRef.current, "gaps", asFeature(result.gaps as MultiPolygon));
      setSource(mapRef.current, "covered", asFeature(result.covered as MultiPolygon));
      setError(null);
    } catch (err) {
      if (id === coverageRequest.current) setError(`Coverage analysis failed: ${(err as Error).message}`);
    }
  }

  async function inspect(at: [number, number]) {
    const hit = stationsRef.current && nearest(at[0], at[1], stationsRef.current);
    if (!hit) return;
    inspectedRef.current = at;
    const id = ++inspectRequest.current;
    const base = { at, name: hit.feature.properties.name, metres: hit.metres };
    setInspection({ ...base, within: null });
    setSource(mapRef.current, "nearest", {
      type: "Feature",
      properties: {},
      geometry: { type: "LineString", coordinates: [at, hit.feature.geometry.coordinates] },
    });
    try {
      const near = await fetchJson<StationCollection>(
        `/api/stations/nearby?lng=${at[0]}&lat=${at[1]}&radius_m=${radiusRef.current}`,
      );
      if (id === inspectRequest.current) setInspection({ ...base, within: near.features.length });
    } catch (err) {
      if (id === inspectRequest.current) setError(`Station search failed: ${(err as Error).message}`);
    }
  }

  function clearInspection() {
    inspectRequest.current++;
    inspectedRef.current = null;
    setInspection(null);
    setSource(mapRef.current, "nearest", EMPTY);
  }

  function chooseTool(next: "inspect" | "draw") {
    if (!drawRef.current) return;
    if (next === "draw") drawRef.current.begin();
    else drawRef.current.cancel();
    clearCoverage();
    clearInspection();
    setDraft(null);
    setError(null);
    selectTool(next);
  }

  useEffect(() => {
    if (!container.current) return;
    const map = createMap(container.current, { center: [-0.128, 51.507], zoom: 12 });
    mapRef.current = map;

    map.on("load", async () => {
      addSources(map, ["buffers", "covered", "gaps", "nearest", "stations"]);
      map.addLayer({ id: "buffers", type: "fill", source: "buffers", paint: { "fill-color": "#0d9488", "fill-opacity": 0.14 } });
      map.addLayer({ id: "covered", type: "fill", source: "covered", paint: { "fill-color": "#0d9488", "fill-opacity": 0.25 } });
      map.addLayer({ id: "gaps", type: "fill", source: "gaps", paint: { "fill-color": "#ea580c", "fill-opacity": 0.4 } });
      map.addLayer({ id: "nearest", type: "line", source: "nearest", paint: { "line-color": "#1d4ed8", "line-width": 2, "line-dasharray": [2, 1] } });
      map.addLayer({
        id: "stations",
        type: "circle",
        source: "stations",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 2, 14, 6],
          "circle-color": "#0f766e",
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 1,
        },
      });
      drawRef.current = createAreaDraw(map, {
        change: updateDraft,
        finish(area) {
          updateDraft(area);
          selectTool("edit");
          void analyse(area);
        },
      });
      try {
        const stations = await fetchJson<StationCollection>("/api/stations");
        stationsRef.current = stations;
        setSource(map, "stations", stations);
        setStationCount(stations.features.length);
      } catch (err) {
        setError(`Could not load stations: ${(err as Error).message}`);
      }
      setReady(true);
    });

    map.on("click", (e: MapMouseEvent) => {
      if (toolRef.current === "inspect") void inspect([e.lngLat.lng, e.lngLat.lat]);
    });

    return () => {
      drawRef.current?.destroy();
      drawRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // Map is created once; its handlers read live values through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Radius changes: wait for the slider to settle, then refresh everything
  // that depends on it.
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const buffers = await fetchJson<{ radiusM: number; geometry: MultiPolygon }>(
          `/api/stations/buffers?radius_m=${radius}`,
        );
        if (cancelled) return;
        buffersRef.current = buffers;
        setSource(mapRef.current, "buffers", asFeature(buffers.geometry));
        const area = drawRef.current?.current() ?? null;
        updateDraft(area);
        if (area && toolRef.current === "edit") void analyse(area);
        if (inspectedRef.current) void inspect(inspectedRef.current);
      } catch (err) {
        if (!cancelled) setError(`Could not load buffers: ${(err as Error).message}`);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [radius, ready]);

  function changeRadius(next: number) {
    radiusRef.current = next;
    setRadius(next);
    clearCoverage();
    updateDraft(drawRef.current?.current() ?? null);
  }

  const buttonClass = (active: boolean) =>
    `rounded px-2 py-1 ${active ? "bg-blue-600 text-white" : "bg-slate-100 hover:bg-slate-200"}`;

  return (
    <>
      <div ref={container} className="h-full w-full" />
      <section className="absolute left-3 top-3 max-h-[calc(100%-1.5rem)] w-72 overflow-auto rounded-lg bg-white/95 p-3 text-sm shadow" aria-label="Coverage controls">
        <h1 className="font-semibold">Bike-share coverage, London</h1>
        <p className="text-slate-600">{stationCount === null ? "Loading stations…" : `${stationCount} stations`}</p>

        <label htmlFor="radius" className="mt-3 flex justify-between">
          <span>Short ride to a station</span>
          <span className="tabular-nums">{radius} m</span>
        </label>
        <input id="radius" type="range" min={100} max={1000} step={50} value={radius} onChange={(e) => changeRadius(Number(e.target.value))} className="w-full" />

        <div className="mt-2 flex gap-1" role="group" aria-label="Tool">
          <button type="button" aria-pressed={tool === "inspect"} className={buttonClass(tool === "inspect")} onClick={() => chooseTool("inspect")}>
            Nearest station
          </button>
          <button type="button" aria-pressed={tool !== "inspect"} className={buttonClass(tool !== "inspect")} onClick={() => chooseTool("draw")}>
            Study area
          </button>
        </div>
        <p className="mt-2 text-slate-600">
          {tool === "inspect" && "Click the map to find the nearest station."}
          {tool === "draw" && "Click to add corners. Click the first corner or press Enter to finish."}
          {tool === "edit" && "Drag corners to reshape, midpoints to add a corner, or the area to move it."}
        </p>
        {tool === "edit" && (
          <div className="mt-2 flex gap-1">
            <button type="button" className={buttonClass(false)} onClick={() => chooseTool("draw")}>Redraw</button>
            <button type="button" className={buttonClass(false)} onClick={() => chooseTool("inspect")}>Delete area</button>
          </div>
        )}

        {inspection && (
          <div className="mt-3 border-t border-slate-200 pt-2">
            <div className="font-medium">{inspection.name}</div>
            <div>{Math.round(inspection.metres)} m away in a straight line</div>
            {inspection.within !== null && (
              <div className="text-slate-600">
                {inspection.within} {inspection.within === 1 ? "station" : "stations"} within {radius} m
              </div>
            )}
          </div>
        )}

        {draft && (
          <div className="mt-3 border-t border-slate-200 pt-2" aria-live="polite">
            <Row label="Study area" value={`${(coverage?.areaKm2 ?? draft.km2).toFixed(2)} km²`} />
            {!coverage && draft.share !== null && <Row label="Covered (estimate)" value={percent(draft.share)} />}
            {tool === "edit" && draft.selfCrossing && (
              <p className="mt-1 text-amber-800">The outline crosses itself. Move a corner to fix it.</p>
            )}
            {coverage && (
              <>
                <Row label="Covered" value={`${percent(coverage.coveredShare)} · ${coverage.coveredKm2.toFixed(2)} km²`} />
                <Row label="Gaps" value={`${percent(1 - coverage.coveredShare)} · ${coverage.gapKm2.toFixed(2)} km²`} />
                <Row label="Stations inside" value={`${coverage.stationsInside} · ${coverage.docksInside} docks`} />
              </>
            )}
          </div>
        )}
        {error && <p className="mt-2 text-red-700">{error}</p>}

        <div className="mt-3 flex gap-3 border-t border-slate-200 pt-2 text-xs text-slate-600">
          <Key colour="#0d9488" label="Covered" />
          <Key colour="#ea580c" label="Gap in study area" />
        </div>
      </section>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2">
      <span className="text-slate-600">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

function Key({ colour, label }: { colour: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className="inline-block h-2.5 w-2.5 rounded-sm opacity-60" style={{ background: colour }} />
      {label}
    </span>
  );
}
