import { serverError, validated } from "@/lib/http";
import { listSensors } from "@/lib/sensors/repo";
import { SensorFeatureCollectionSchema } from "@/lib/sensors/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return validated(SensorFeatureCollectionSchema, await listSensors());
  } catch (err) {
    return serverError("GET /api/sensors", err);
  }
}
