/** Sensor data access. Raw parameterised SQL; GeoJSON is built by PostGIS. */
import { query } from "../db";
import type { DrawnArea } from "../geojson";
import type { SensorFeatureCollection } from "./schema";

// The seeded readings end at a fixed time, so "latest 24 h" is measured from
// each sensor's own most recent reading rather than from now().
const SENSOR_PROPERTIES = `
  'id', s.id, 'code', s.code, 'name', s.name, 'model', s.model, 'status', s.status,
  'pm25Mean24h', agg.pm25_mean, 'latestAt', agg.latest_at`;

const LATEST_AGG = `
  LEFT JOIN LATERAL (
    SELECT round(avg(r.pm25), 1)::float8 AS pm25_mean,
           to_char(max(r.recorded_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS latest_at
    FROM readings r
    WHERE r.sensor_id = s.id
      AND r.recorded_at > (SELECT max(recorded_at) FROM readings WHERE sensor_id = s.id) - interval '24 hours'
  ) agg ON true`;

export async function listSensors(): Promise<SensorFeatureCollection> {
  const rows = await query<{ fc: SensorFeatureCollection }>(`
    SELECT jsonb_build_object(
      'type', 'FeatureCollection',
      'features', coalesce(jsonb_agg(jsonb_build_object(
        'type', 'Feature',
        'geometry', ST_AsGeoJSON(s.geom, 6)::jsonb,
        'properties', jsonb_build_object(${SENSOR_PROPERTIES})
      ) ORDER BY s.code), '[]'::jsonb)
    ) AS fc
    FROM sensors s ${LATEST_AGG}`);
  return rows[0]!.fc;
}

/**
 * Sensors within `radiusM` metres of a point, nearest first.
 * Both sides are cast to geography so the radius and distance are true metres
 * on the spheroid; the cast matches the sensors_geog_gix expression index.
 */
export async function sensorsWithin(
  lng: number,
  lat: number,
  radiusM: number,
): Promise<SensorFeatureCollection> {
  const rows = await query<{ fc: SensorFeatureCollection }>(
    `
    WITH origin AS (
      SELECT ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography AS g
    ),
    hits AS (
      SELECT s.*, ST_Distance(s.geom::geography, origin.g) AS distance_m
      FROM sensors s, origin
      WHERE ST_DWithin(s.geom::geography, origin.g, $3)
    )
    SELECT jsonb_build_object(
      'type', 'FeatureCollection',
      'features', coalesce(jsonb_agg(jsonb_build_object(
        'type', 'Feature',
        'geometry', ST_AsGeoJSON(s.geom, 6)::jsonb,
        'properties', jsonb_build_object(${SENSOR_PROPERTIES},
                        'distanceM', round(s.distance_m::numeric, 0)::float8)
      ) ORDER BY s.distance_m), '[]'::jsonb)
    ) AS fc
    FROM hits s ${LATEST_AGG}`,
    [lng, lat, radiusM],
  );
  return rows[0]!.fc;
}

/**
 * Sensors inside a drawn polygon (boundary included). Containment does not
 * need metres, so this stays in geometry and uses the plain GiST index.
 * Returns null when PostGIS considers the polygon invalid (e.g. self-crossing).
 */
export async function sensorsInArea(area: DrawnArea): Promise<SensorFeatureCollection | null> {
  const rows = await query<{ valid: boolean; fc: SensorFeatureCollection }>(
    `
    WITH area AS (
      SELECT ST_SetSRID(ST_GeomFromGeoJSON($1), 4326) AS g
    ),
    hits AS (
      SELECT s.* FROM sensors s, area WHERE ST_IsValid(area.g) AND ST_Intersects(s.geom, area.g)
    )
    SELECT (SELECT ST_IsValid(g) FROM area) AS valid,
    jsonb_build_object(
      'type', 'FeatureCollection',
      'features', coalesce(jsonb_agg(jsonb_build_object(
        'type', 'Feature',
        'geometry', ST_AsGeoJSON(s.geom, 6)::jsonb,
        'properties', jsonb_build_object(${SENSOR_PROPERTIES})
      ) ORDER BY s.code), '[]'::jsonb)
    ) AS fc
    FROM hits s ${LATEST_AGG}`,
    [JSON.stringify(area)],
  );
  const row = rows[0]!;
  return row.valid ? row.fc : null;
}
