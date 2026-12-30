/** Zod schemas for the GeoJSON that crosses the API boundary. */
import { z } from "zod";

const PositionSchema = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);

const DrawnRingSchema = z
  .array(PositionSchema)
  .min(4, "a ring needs at least 4 positions")
  .max(1000, "a ring can have at most 1000 positions")
  .refine((ring) => {
    const first = ring[0];
    const last = ring[ring.length - 1];
    return !!first && !!last && first[0] === last[0] && first[1] === last[1];
  }, "the ring must be closed (first and last position equal)");

/** A polygon drawn by the user: one closed ring, bounded in size. */
export const DrawnAreaSchema = z.object({
  type: z.literal("Polygon"),
  coordinates: z.array(DrawnRingSchema).length(1, "exactly one ring is supported"),
});
export type DrawnArea = z.infer<typeof DrawnAreaSchema>;

export const PointSchema = z.object({ type: z.literal("Point"), coordinates: PositionSchema });
export const LineStringSchema = z.object({
  type: z.literal("LineString"),
  coordinates: z.array(PositionSchema),
});
export const PolygonSchema = z.object({
  type: z.literal("Polygon"),
  coordinates: z.array(z.array(PositionSchema)),
});
export const MultiPolygonSchema = z.object({
  type: z.literal("MultiPolygon"),
  coordinates: z.array(z.array(z.array(PositionSchema))),
});
export type MultiPolygonGeometry = z.infer<typeof MultiPolygonSchema>;

export function featureCollection<G extends z.ZodType, P extends z.ZodType>(geometry: G, properties: P) {
  return z.object({
    type: z.literal("FeatureCollection"),
    features: z.array(z.object({ type: z.literal("Feature"), geometry, properties })),
  });
}
