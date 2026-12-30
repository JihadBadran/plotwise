import { NextResponse } from "next/server";
import { badRequest, invalidJson, serverError, validated } from "@/lib/http";
import { sensorsInArea } from "@/lib/sensors/repo";
import { SensorFeatureCollectionSchema, WithinRequestSchema } from "@/lib/sensors/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return invalidJson();
  }
  const parsed = WithinRequestSchema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error);
  try {
    const sensors = await sensorsInArea(parsed.data.area);
    if (!sensors) {
      return NextResponse.json(
        { error: { code: "invalid_area", message: "The area is not a valid polygon (its outline may cross itself)." } },
        { status: 400 },
      );
    }
    return validated(SensorFeatureCollectionSchema, sensors);
  } catch (err) {
    return serverError("POST /api/sensors/within", err);
  }
}
