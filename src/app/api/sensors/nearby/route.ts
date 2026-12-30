import type { NextRequest } from "next/server";
import { badRequest, serverError, validated } from "@/lib/http";
import { sensorsWithin } from "@/lib/sensors/repo";
import { NearbyQuerySchema, SensorFeatureCollectionSchema } from "@/lib/sensors/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const parsed = NearbyQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return badRequest(parsed.error);
  const { lng, lat, radius_m } = parsed.data;
  try {
    return validated(SensorFeatureCollectionSchema, await sensorsWithin(lng, lat, radius_m));
  } catch (err) {
    return serverError("GET /api/sensors/nearby", err);
  }
}
