/** Task 2: invented delivery zones, orders, depot and assumptions for Leeds. */
import type { PoolClient } from "pg";
import { mulberry32 } from "./random";

type Position = [number, number];

// Zone corners as a grid of shared nodes, so neighbours meet exactly with no
// gaps or overlaps. Rows run south to north, columns west to east.
const NODES: Position[][] = [
  [[-1.622, 53.768], [-1.577, 53.764], [-1.541, 53.767], [-1.498, 53.763], [-1.452, 53.769]],
  [[-1.627, 53.797], [-1.572, 53.794], [-1.536, 53.796], [-1.501, 53.793], [-1.447, 53.799]],
  [[-1.619, 53.832], [-1.579, 53.835], [-1.539, 53.831], [-1.495, 53.836], [-1.455, 53.83]],
];
// [code, name, km per drop, orders to generate], in grid order.
const ZONES: [string, string, string, number][] = [
  ["Z1", "Armley and Wortley", "2.4", 74],
  ["Z2", "Holbeck", "1.6", 96],
  ["Z3", "Hunslet", "1.8", 88],
  ["Z4", "Temple Newsam", "3.6", 41],
  ["Z5", "Kirkstall", "2.2", 82],
  ["Z6", "City Centre and Hyde Park", "1.2", 168],
  ["Z7", "Harehills", "1.5", 127],
  ["Z8", "Cross Gates and Seacroft", "3.1", 57],
];
const DEPOT = { name: "Leeds Dock depot", at: [-1.5327, 53.7913] as Position };

const ringOf = (index: number): Position[] => {
  const row = Math.floor(index / 4);
  const col = index % 4;
  const at = (r: number, c: number) => NODES[r]![c]!;
  return [at(row, col), at(row, col + 1), at(row + 1, col + 1), at(row + 1, col), at(row, col)];
};

/** Uniform point in a convex quad, by bilinear interpolation of its corners. */
function pointIn([a, b, c, d]: Position[], u: number, v: number): Position {
  const mix = (i: 0 | 1) => (1 - v) * ((1 - u) * a![i] + u * b![i]) + v * ((1 - u) * d![i] + u * c![i]);
  return [Number(mix(0).toFixed(6)), Number(mix(1).toFixed(6))];
}

export async function seedPlanner(client: PoolClient): Promise<string> {
  const random = mulberry32(7);
  // Saved plans are the user's data and are left alone.
  await client.query("TRUNCATE depots, delivery_zones, delivery_orders, planning_assumptions RESTART IDENTITY");
  await client.query("INSERT INTO depots (name, geom) VALUES ($1, ST_SetSRID(ST_MakePoint($2, $3), 4326))", [
    DEPOT.name,
    ...DEPOT.at,
  ]);

  // Two orders sit exactly on corners shared by several zones, to exercise the
  // tie-break in the assignment query.
  const orders: Position[] = [NODES[1]![1]!, NODES[1]![2]!];
  for (const [i, [code, name, km, count]] of ZONES.entries()) {
    const ring = ringOf(i);
    await client.query(
      `INSERT INTO delivery_zones (code, name, km_per_drop, geom)
       VALUES ($1, $2, $3, ST_SetSRID(ST_GeomFromGeoJSON($4), 4326))`,
      [code, name, km, JSON.stringify({ type: "Polygon", coordinates: [ring] })],
    );
    for (let n = 0; n < count; n++) orders.push(pointIn(ring, 0.03 + random() * 0.94, 0.03 + random() * 0.94));
  }
  await client.query(
    `INSERT INTO delivery_orders (geom)
     SELECT ST_SetSRID(ST_MakePoint(lon, lat), 4326)
     FROM unnest($1::float8[], $2::float8[]) WITH ORDINALITY AS t (lon, lat, n) ORDER BY n`,
    [orders.map((o) => o[0]), orders.map((o) => o[1])],
  );
  await client.query(
    `INSERT INTO planning_assumptions
       (speed_kmh, handling_min, shift_hours, utilisation_pct, wage_per_hour, cost_per_km)
     VALUES (15, 4, 8, 80, 12.60, 0.18)`,
  );
  return `${ZONES.length} delivery zones with ${orders.length} orders`;
}
