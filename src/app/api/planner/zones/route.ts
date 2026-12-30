import { z } from "zod";
import { getHandler, validated } from "@/lib/http";
import { loadPlannerSetup } from "@/lib/planner/repo";
import { PlannerSetupSchema } from "@/lib/planner/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = getHandler("GET /api/planner/zones", z.object({}), async () =>
  validated(PlannerSetupSchema, await loadPlannerSetup()),
);
