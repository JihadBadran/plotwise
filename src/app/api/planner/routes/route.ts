import { NextResponse } from "next/server";
import { getHandler } from "@/lib/http";
import { loadPlannerSetup } from "@/lib/planner/repo";
import { metresBetween, planTrips } from "@/lib/planner/routes";
import { type Routes, RoutesQuerySchema, RoutesSchema } from "@/lib/planner/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const km = (metres: number) => Math.round(metres / 10) / 100;

// Seeding runs before the server starts, so a restart clears this. After running
// `npm run db:seed` by hand, restart the app.
const cache = new Map<number, Routes>();

export const GET = getHandler("GET /api/planner/routes", RoutesQuerySchema, async ({ max_orders }) => {
  const cached = cache.get(max_orders);
  if (cached) return NextResponse.json(cached);

  const setup = await loadPlannerSetup();
  const depot = setup.depot.geometry.coordinates;
  const orders = setup.orders.features.map((f) => f.geometry.coordinates);
  const trips = planTrips(depot, orders, max_orders);
  const data = RoutesSchema.parse({
    maxOrders: max_orders,
    orders: orders.length,
    km: km(trips.reduce((sum, t) => sum + t.metres, 0)),
    // Where the method starts: a separate trip for every order.
    separateKm: km(orders.reduce((sum, o) => sum + 2 * metresBetween(depot, o), 0)),
    trips: {
      type: "FeatureCollection",
      features: trips.map((t, i) => ({
        type: "Feature",
        geometry: { type: "LineString", coordinates: [depot, ...t.stops.map((s) => orders[s]!), depot] },
        properties: { trip: i + 1, orders: t.stops.length, km: km(t.metres) },
      })),
    },
  });
  cache.set(max_orders, data);
  return NextResponse.json(data);
});
