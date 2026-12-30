import { z } from "zod";
import { getHandler, validated } from "@/lib/http";
import { listStations } from "@/lib/stations/repo";
import { StationCollectionSchema } from "@/lib/stations/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = getHandler("GET /api/stations", z.object({}), async () =>
  validated(StationCollectionSchema, await listStations()),
);
