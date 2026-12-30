import { postHandler, validated } from "@/lib/http";
import { buildPlan, ENGINE_VERSION } from "@/lib/planner/engine";
import { saveRun } from "@/lib/planner/repo";
import { PlanInputsSchema, SavedRunSchema } from "@/lib/planner/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = postHandler("POST /api/planner/runs", PlanInputsSchema, async (inputs) => {
  const result = buildPlan(inputs);
  return validated(SavedRunSchema, { id: await saveRun(ENGINE_VERSION, inputs, result) });
});
