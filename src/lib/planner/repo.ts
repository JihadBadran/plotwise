/** Planner data access. Raw parameterised SQL; numerics leave as text. */
import { query } from "../db";
import type { PlanInputs, PlannerSetup, PlanResult } from "./schema";

/**
 * ST_Intersects counts the boundary as inside, so an order on a shared edge
 * matches two zones. DISTINCT ON keeps the first zone by code, so every order
 * is counted exactly once and always in the same zone.
 */
const ASSIGNED = `
  assigned AS (
    SELECT DISTINCT ON (o.id) o.id, o.geom, z.code
    FROM delivery_orders o
    LEFT JOIN delivery_zones z ON ST_Intersects(z.geom, o.geom)
    ORDER BY o.id, z.code
  )`;

export async function loadPlannerSetup(): Promise<PlannerSetup> {
  const rows = await query<{ setup: PlannerSetup }>(`
    WITH ${ASSIGNED},
    counts AS (SELECT code, count(*) AS n FROM assigned GROUP BY code)
    SELECT jsonb_build_object(
      'zones', (SELECT jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(
          jsonb_build_object('type', 'Feature', 'geometry', ST_AsGeoJSON(z.geom, 6)::jsonb,
            'properties', jsonb_build_object(
              'code', z.code, 'name', z.name,
              'orders', coalesce(c.n, 0)::text,
              'kmPerDrop', trim_scale(z.km_per_drop)::text,
              'areaKm2', round((ST_Area(z.geom::geography) / 1e6)::numeric, 2)))
          ORDER BY z.code), '[]'::jsonb))
        FROM delivery_zones z LEFT JOIN counts c USING (code)),
      'orders', (SELECT jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(
          jsonb_build_object('type', 'Feature', 'geometry', ST_AsGeoJSON(geom, 6)::jsonb,
            'properties', jsonb_build_object('zone', code)) ORDER BY id), '[]'::jsonb))
        FROM assigned),
      'depot', (SELECT jsonb_build_object('name', name, 'geometry', ST_AsGeoJSON(geom, 6)::jsonb)
        FROM depots ORDER BY id LIMIT 1),
      'assumptions', (SELECT jsonb_build_object(
          'speedKmh', trim_scale(speed_kmh)::text, 'handlingMin', trim_scale(handling_min)::text,
          'shiftHours', trim_scale(shift_hours)::text, 'utilisationPct', trim_scale(utilisation_pct)::text,
          'wagePerHour', wage_per_hour::text, 'costPerKm', cost_per_km::text)
        FROM planning_assumptions),
      'unassignedOrders', (SELECT count(*) FROM assigned WHERE code IS NULL)
    ) AS setup`);
  return rows[0]!.setup;
}

/** Orders within a distance in metres of the depot. */
export async function ordersNearDepot(radiusM: number) {
  const rows = await query<{ count: number; total: number }>(
    `SELECT count(*) FILTER (WHERE near)::int AS count, count(*)::int AS total
     FROM (
       SELECT o.id IN (
         SELECT n.id FROM delivery_orders n, (SELECT geom::geography AS g FROM depots ORDER BY id LIMIT 1) d
         WHERE ST_DWithin(n.geom::geography, d.g, $1)
       ) AS near
       FROM delivery_orders o
     ) t`,
    [radiusM],
  );
  return { radiusM, ...rows[0]! };
}

export async function saveRun(engineVersion: string, inputs: PlanInputs, result: PlanResult): Promise<number> {
  const rows = await query<{ id: number }>(
    "INSERT INTO plan_runs (engine_version, inputs, result) VALUES ($1, $2, $3) RETURNING id",
    [engineVersion, JSON.stringify(inputs), JSON.stringify(result)],
  );
  return rows[0]!.id;
}

export async function loadRun(id: number) {
  const rows = await query<{ id: number; engineVersion: string; inputs: unknown; result: unknown }>(
    `SELECT id, engine_version AS "engineVersion", inputs, result FROM plan_runs WHERE id = $1`,
    [id],
  );
  return rows[0] ?? null;
}
