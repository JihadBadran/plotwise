import { invalidArea, postHandler, validated } from "@/lib/http";
import { analyseCoverage } from "@/lib/stations/repo";
import { CoverageRequestSchema, CoverageResponseSchema } from "@/lib/stations/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = postHandler("POST /api/coverage", CoverageRequestSchema, async ({ area, radiusM }) => {
  const coverage = await analyseCoverage(area, radiusM);
  return coverage ? validated(CoverageResponseSchema, coverage) : invalidArea();
});
