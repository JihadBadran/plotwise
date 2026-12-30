/** Station data access. Raw parameterised SQL; distances and areas use geography. */
import { query } from "../db";
import type { DrawnArea, MultiPolygonGeometry } from "../geojson";
import type { Coverage, StationCollection } from "./schema";

const COLLECTION = (extra: string, order: string) => `
  SELECT jsonb_build_object('type', 'FeatureCollection', 'features',
    coalesce(jsonb_agg(jsonb_build_object(
      'type', 'Feature',
      'geometry', ST_AsGeoJSON(s.geom, 6)::jsonb,
      'properties', jsonb_build_object('id', s.id, 'name', s.name, 'area', s.area, 'docks', s.docks${extra})
    ) ORDER BY ${order}), '[]'::jsonb)) AS fc`;

export async function listStations(): Promise<StationCollection> {
  const rows = await query<{ fc: StationCollection }>(`${COLLECTION("", "s.id")} FROM stations s`);
  return rows[0]!.fc;
}

/** Stations within a radius in metres, nearest first. */
export async function stationsWithin(lng: number, lat: number, radiusM: number): Promise<StationCollection> {
  const rows = await query<{ fc: StationCollection }>(
    `WITH origin AS (SELECT ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography AS g),
     hits AS (
       SELECT s.*, ST_Distance(s.geom::geography, origin.g) AS distance_m
       FROM stations s, origin
       WHERE ST_DWithin(s.geom::geography, origin.g, $3)
     )
     ${COLLECTION(", 'distanceM', round(s.distance_m)::float8", "s.distance_m, s.id")} FROM hits s`,
    [lng, lat, radiusM],
  );
  return rows[0]!.fc;
}

/** All station buffers merged into one shape, for display and Turf feedback. */
export async function stationBuffers(radiusM: number): Promise<MultiPolygonGeometry> {
  const rows = await query<{ g: MultiPolygonGeometry }>(
    `SELECT ST_AsGeoJSON(ST_Multi(ST_Union(ST_Buffer(geom::geography, $1)::geometry)), 6)::jsonb AS g
     FROM stations`,
    [radiusM],
  );
  return rows[0]!.g;
}

/**
 * Split a study area into the part within `radiusM` of a station and the gaps.
 *
 * Buffers are built on geography so the radius is in metres. Stations just
 * outside the area still cover part of it, so candidates are found with
 * ST_DWithin against the area, not ST_Intersects.
 * Returns null when the polygon is invalid.
 */
export async function analyseCoverage(area: DrawnArea, radiusM: number): Promise<Coverage | null> {
  const input = JSON.stringify(area);
  // Checked first: the overlay functions below raise on invalid input.
  const valid = await query<{ ok: boolean }>(
    `SELECT ST_IsValid(g) AND ST_Area(g) > 0 AS ok
     FROM (SELECT ST_SetSRID(ST_GeomFromGeoJSON($1), 4326) AS g) t`,
    [input],
  );
  if (!valid[0]?.ok) return null;

  const rows = await query<Omit<Coverage, "radiusM" | "gapKm2" | "coveredShare">>(
    `WITH area AS (SELECT ST_SetSRID(ST_GeomFromGeoJSON($1), 4326) AS g),
     buffers AS (
       SELECT ST_Union(ST_Buffer(s.geom::geography, $2)::geometry) AS g
       FROM stations s, area
       WHERE ST_DWithin(s.geom::geography, area.g::geography, $2)
     ),
     parts AS (
       SELECT area.g AS whole,
              -- 3 = keep polygons only: drops slivers where shapes merely touch.
              ST_Multi(ST_CollectionExtract(coalesce(ST_Intersection(area.g, buffers.g), ST_GeomFromText('POLYGON EMPTY', 4326)), 3)) AS covered,
              ST_Multi(ST_CollectionExtract(coalesce(ST_Difference(area.g, buffers.g), area.g), 3)) AS gaps
       FROM area, buffers
     ),
     inside AS (
       SELECT count(*)::int AS n, coalesce(sum(s.docks), 0)::int AS docks
       FROM stations s, area WHERE ST_Intersects(s.geom, area.g)
     )
     SELECT ST_Area(whole::geography) / 1e6   AS "areaKm2",
            ST_Area(covered::geography) / 1e6 AS "coveredKm2",
            inside.n     AS "stationsInside",
            inside.docks AS "docksInside",
            ST_AsGeoJSON(covered, 6)::jsonb AS covered,
            ST_AsGeoJSON(gaps, 6)::jsonb    AS gaps
     FROM parts, inside`,
    [input, radiusM],
  );
  const row = rows[0]!;
  const coveredKm2 = Math.min(row.coveredKm2, row.areaKm2);
  return {
    ...row,
    coveredKm2,
    radiusM,
    gapKm2: row.areaKm2 - coveredKm2,
    coveredShare: coveredKm2 / row.areaKm2,
  };
}
