/**
 * Client-side geometry (Turf.js) for instant feedback while drawing. The
 * authoritative result still comes from PostGIS once the area is finished.
 */
import {
  area,
  booleanPointInPolygon,
  circle,
  distance,
  feature,
  featureCollection,
  intersect,
  kinks,
  nearestPoint,
  point,
  polygon as turfPolygon,
} from "@turf/turf";
import type { Feature, FeatureCollection, MultiPolygon, Point, Polygon } from "geojson";

export function areaKm2(polygon: Polygon): number {
  return area(polygon) / 1_000_000;
}

export function countInside(sensors: FeatureCollection<Point>, polygon: Polygon): number {
  return sensors.features.filter((f) =>
    booleanPointInPolygon(point(f.geometry.coordinates), polygon),
  ).length;
}

export function isSelfCrossing(polygon: Polygon): boolean {
  // While drawing, the pointer often sits on the last corner. A repeated point
  // is not a crossing, but Turf would report one.
  const rings = polygon.coordinates.map((ring) =>
    ring.filter((p, i) => i === 0 || p[0] !== ring[i - 1]![0] || p[1] !== ring[i - 1]![1]),
  );
  if (rings.some((ring) => ring.length < 4)) return false;
  return kinks(turfPolygon(rings)).features.length > 0;
}

export function searchCircle(lng: number, lat: number, radiusM: number): Feature<Polygon> {
  return circle([lng, lat], radiusM / 1000, { steps: 72, units: "kilometers" });
}

/** Share (0 to 1) of an area that lies within the merged station buffers. */
export function coveredShare(polygon: Polygon, buffers: MultiPolygon): number {
  const total = area(polygon);
  if (total === 0) return 0;
  const overlap = intersect(
    featureCollection<Polygon | MultiPolygon>([feature(polygon), feature(buffers)]),
  );
  return overlap ? Math.min(1, area(overlap) / total) : 0;
}

export function nearest<P>(
  lng: number,
  lat: number,
  candidates: FeatureCollection<Point, P>,
): { feature: Feature<Point, P>; metres: number } | null {
  if (candidates.features.length === 0) return null;
  const hit = nearestPoint([lng, lat], candidates as FeatureCollection<Point>);
  const found = candidates.features[hit.properties.featureIndex]!;
  return {
    feature: found,
    metres: distance([lng, lat], found.geometry.coordinates, { units: "kilometers" }) * 1000,
  };
}
