import { isDeepStrictEqual } from "node:util";
import { apiError, serverError, validated } from "@/lib/http";
import { buildPlan } from "@/lib/planner/engine";
import { loadRun } from "@/lib/planner/repo";
import { PlanInputsSchema, RunCheckSchema, RunIdSchema } from "@/lib/planner/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Load a saved plan and recompute it from its stored inputs. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = RunIdSchema.safeParse((await params).id);
  if (!id.success) return apiError(400, "invalid_request", "The run id must be a positive whole number.");
  try {
    const run = await loadRun(id.data);
    if (!run) return apiError(404, "not_found", "No saved plan has that id.");
    const recomputed = buildPlan(PlanInputsSchema.parse(run.inputs));
    return validated(RunCheckSchema, {
      ...run,
      // Round-trip through JSON so both sides are compared in stored form.
      reproduced: isDeepStrictEqual(JSON.parse(JSON.stringify(recomputed)), run.result),
    });
  } catch (err) {
    return serverError("GET /api/planner/runs/[id]", err);
  }
}
