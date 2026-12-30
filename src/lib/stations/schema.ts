import { z } from "zod";
import { DrawnAreaSchema, featureCollection, MultiPolygonSchema, PointSchema } from "../geojson";

const StationPropertiesSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  area: z.string(),
  docks: z.number().int(),
  distanceM: z.number().optional(), // only on "nearby" results
});
export const StationCollectionSchema = featureCollection(PointSchema, StationPropertiesSchema);
export type StationCollection = z.infer<typeof StationCollectionSchema>;

// A "short ride" buffer: 100 m to 2 km.
const BufferRadius = z.number().int("radius must be a whole number of metres").min(100).max(2000);

export const NearbyStationsQuerySchema = z.object({
  lng: z.coerce.number().min(-180).max(180),
  lat: z.coerce.number().min(-90).max(90),
  radius_m: z.coerce.number().min(50).max(10_000).default(500),
});
export const BuffersQuerySchema = z.object({ radius_m: z.coerce.number().pipe(BufferRadius) });
export const BuffersResponseSchema = z.object({ radiusM: z.number(), geometry: MultiPolygonSchema });

export const CoverageRequestSchema = z.object({ area: DrawnAreaSchema, radiusM: BufferRadius });
export const CoverageResponseSchema = z.object({
  radiusM: z.number(),
  areaKm2: z.number().nonnegative(),
  coveredKm2: z.number().nonnegative(),
  gapKm2: z.number().nonnegative(),
  coveredShare: z.number().min(0).max(1),
  stationsInside: z.number().int().nonnegative(),
  docksInside: z.number().int().nonnegative(),
  covered: MultiPolygonSchema,
  gaps: MultiPolygonSchema,
});
export type Coverage = z.infer<typeof CoverageResponseSchema>;
