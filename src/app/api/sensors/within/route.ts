import { invalidArea, postHandler, validated } from "@/lib/http";
import { sensorsInArea } from "@/lib/sensors/repo";
import { SensorFeatureCollectionSchema, WithinRequestSchema } from "@/lib/sensors/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = postHandler("POST /api/sensors/within", WithinRequestSchema, async ({ area }) => {
  const sensors = await sensorsInArea(area);
  return sensors ? validated(SensorFeatureCollectionSchema, sensors) : invalidArea();
});
