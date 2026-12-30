import { invalidArea, postHandler, validated } from "@/lib/http";
import { answerQuestion } from "@/lib/rag/answer";
import { AskRequestSchema, AskResponseSchema } from "@/lib/rag/schema";
import { selectionPassages } from "@/lib/rag/selection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = postHandler("POST /api/ask", AskRequestSchema, async ({ question, selection }) => {
  const extra = await selectionPassages(selection);
  if (!extra) return invalidArea();
  return validated(AskResponseSchema, await answerQuestion(question, { extra }));
});
