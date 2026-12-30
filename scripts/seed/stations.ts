/** Task 1: London cycle hire stations (data/stations.geojson, CC0, see README). */
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PoolClient } from "pg";
import { z } from "zod";
import { featureCollection, PointSchema } from "../../src/lib/geojson";

const SourceSchema = featureCollection(
  PointSchema,
  z.object({ id: z.number().int(), name: z.string(), area: z.string(), docks: z.number().int() }),
);

export async function seedStations(client: PoolClient): Promise<string> {
  const raw = await readFile(path.resolve(process.cwd(), "data/stations.geojson"), "utf8");
  const { features } = SourceSchema.parse(JSON.parse(raw));
  await client.query("TRUNCATE stations");
  await client.query(
    `INSERT INTO stations (id, name, area, docks, geom)
     SELECT id, name, area, docks, ST_SetSRID(ST_MakePoint(lon, lat), 4326)
     FROM unnest($1::int[], $2::text[], $3::text[], $4::int[], $5::float8[], $6::float8[])
       AS t (id, name, area, docks, lon, lat)`,
    [
      features.map((f) => f.properties.id),
      features.map((f) => f.properties.name),
      features.map((f) => f.properties.area),
      features.map((f) => f.properties.docks),
      features.map((f) => f.geometry.coordinates[0]),
      features.map((f) => f.geometry.coordinates[1]),
    ],
  );
  return `${features.length} bike-share stations`;
}
