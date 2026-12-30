import { getHandler, validated } from "@/lib/http";
import { stationBuffers } from "@/lib/stations/repo";
import { BuffersQuerySchema, BuffersResponseSchema } from "@/lib/stations/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = getHandler("GET /api/stations/buffers", BuffersQuerySchema, async ({ radius_m }) =>
  validated(BuffersResponseSchema, { radiusM: radius_m, geometry: await stationBuffers(radius_m) }),
);
