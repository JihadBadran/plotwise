import { getHandler, validated } from "@/lib/http";
import { stationsWithin } from "@/lib/stations/repo";
import { NearbyStationsQuerySchema, StationCollectionSchema } from "@/lib/stations/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = getHandler("GET /api/stations/nearby", NearbyStationsQuerySchema, async (q) =>
  validated(StationCollectionSchema, await stationsWithin(q.lng, q.lat, q.radius_m)),
);
