import { getHandler, validated } from "@/lib/http";
import { sensorsWithin } from "@/lib/sensors/repo";
import { NearbyQuerySchema, SensorFeatureCollectionSchema } from "@/lib/sensors/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = getHandler("GET /api/sensors/nearby", NearbyQuerySchema, async (q) =>
  validated(SensorFeatureCollectionSchema, await sensorsWithin(q.lng, q.lat, q.radius_m)),
);
