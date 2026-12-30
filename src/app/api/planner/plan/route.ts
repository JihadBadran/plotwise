import { postHandler, validated } from "@/lib/http";
import { buildPlan } from "@/lib/planner/engine";
import { PlanInputsSchema, PlanResultSchema } from "@/lib/planner/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = postHandler("POST /api/planner/plan", PlanInputsSchema, async (inputs) =>
  validated(PlanResultSchema, buildPlan(inputs)),
);
