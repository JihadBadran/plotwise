import { postHandler, validated } from "@/lib/http";
import { answerQuestion } from "@/lib/rag/answer";
import { AskRequestSchema, AskResponseSchema } from "@/lib/rag/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = postHandler("POST /api/ask", AskRequestSchema, async ({ question }) =>
  validated(AskResponseSchema, await answerQuestion(question)),
);
