import { getHandler, validated } from "@/lib/http";
import { ordersNearDepot } from "@/lib/planner/repo";
import { DepotOrdersQuerySchema, DepotOrdersSchema } from "@/lib/planner/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = getHandler("GET /api/planner/depot-orders", DepotOrdersQuerySchema, async ({ radius_m }) =>
  validated(DepotOrdersSchema, await ordersNearDepot(radius_m)),
);
