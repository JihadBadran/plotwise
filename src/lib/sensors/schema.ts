import { z } from "zod";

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

const PositionSchema = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);

const RingSchema = z
  .array(PositionSchema)
  .min(4, "a ring needs at least 4 positions")
  .max(1000, "a ring can have at most 1000 positions")
  .refine((ring) => {
    const first = ring[0];
    const last = ring[ring.length - 1];
    return !!first && !!last && first[0] === last[0] && first[1] === last[1];
  }, "the ring must be closed (first and last position equal)");

/** POST /api/sensors/within request body. */
export const WithinRequestSchema = z.object({
  area: z.object({
    type: z.literal("Polygon"),
    coordinates: z.array(RingSchema).length(1, "exactly one ring is supported"),
  }),
});
export type StudyArea = z.infer<typeof WithinRequestSchema>["area"];
