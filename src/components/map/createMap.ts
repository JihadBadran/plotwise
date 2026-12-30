import type { FeatureCollection, GeoJSON } from "geojson";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MlMap } from "maplibre-gl";

const STYLE_URL = process.env.NEXT_PUBLIC_MAP_STYLE ?? "https://tiles.openfreemap.org/styles/positron";

export const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };

export function createMap(container: HTMLElement, view: { center: [number, number]; zoom: number }): MlMap {
  // MapLibre derives its worker URL from import.meta.url, which a bundler
  // rewrites; without this the worker 404s and no GeoJSON is ever drawn.
  maplibregl.setWorkerUrl(
    new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString(),
  );
  const map = new maplibregl.Map({ container, style: STYLE_URL, ...view });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  return map;
}

export function addSources(map: MlMap, ids: string[]): void {
  for (const id of ids) map.addSource(id, { type: "geojson", data: EMPTY });
}

export function setSource(map: MlMap | null, id: string, data: GeoJSON): void {
  (map?.getSource(id) as GeoJSONSource | undefined)?.setData(data);
}

export function showPopup(map: MlMap, at: [number, number], title: string, detail: string): void {
  // Built with textContent, so names from the database are never parsed as HTML.
  const node = document.createElement("div");
  node.className = "text-sm";
  const heading = document.createElement("strong");
  heading.textContent = title;
  const body = document.createElement("div");
  body.textContent = detail;
  node.append(heading, body);
  new maplibregl.Popup({ offset: 10 }).setLngLat(at).setDOMContent(node).addTo(map);
}
