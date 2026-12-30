import { z } from "zod";
import { DrawnAreaSchema } from "../geojson";

const SensorPropertiesSchema = z.object({
  id: z.number().int(),
  code: z.string(),
  name: z.string(),
  model: z.string(),
  status: z.enum(["active", "maintenance", "offline"]),
  // Mean of the latest 24 hourly readings; null when the sensor has none.
  pm25Mean24h: z.number().nullable(),
  latestAt: z.string().nullable(),
  // Present only on "nearby" results.
  distanceM: z.number().optional(),
});

export const SensorFeatureCollectionSchema = z.object({
  type: z.literal("FeatureCollection"),
  features: z.array(
    z.object({
      type: z.literal("Feature"),
      geometry: z.object({
        type: z.literal("Point"),
        coordinates: z.tuple([z.number(), z.number()]),
      }),
      properties: SensorPropertiesSchema,
    }),
  ),
});
export type SensorFeatureCollection = z.infer<typeof SensorFeatureCollectionSchema>;
export type SensorProperties = z.infer<typeof SensorPropertiesSchema>;

/** GET /api/sensors/nearby query string. */
export const NearbyQuerySchema = z.object({
  lng: z.coerce.number().min(-180).max(180),
  lat: z.coerce.number().min(-90).max(90),
  radius_m: z.coerce.number().min(50).max(50_000).default(2000),
});

/** POST /api/sensors/within request body. */
export const WithinRequestSchema = z.object({ area: DrawnAreaSchema });
