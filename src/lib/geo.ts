/**
 * Client-side geometry (Turf.js) for instant feedback while drawing. The
 * authoritative result still comes from PostGIS once the area is finished.
 */
import {
  area,
  booleanPointInPolygon,
  circle,
  kinks,
  point,
  polygon as turfPolygon,
} from "@turf/turf";
import type { Feature, FeatureCollection, Point, Polygon } from "geojson";

export function areaKm2(polygon: Polygon): number {
  return area(polygon) / 1_000_000;
}

export function countInside(sensors: FeatureCollection<Point>, polygon: Polygon): number {
  return sensors.features.filter((f) =>
    booleanPointInPolygon(point(f.geometry.coordinates), polygon),
  ).length;
}

export function isSelfCrossing(polygon: Polygon): boolean {
  return kinks(turfPolygon(polygon.coordinates)).features.length > 0;
}

export function searchCircle(lng: number, lat: number, radiusM: number): Feature<Polygon> {
  return circle([lng, lat], radiusM / 1000, { steps: 72, units: "kilometers" });
}
