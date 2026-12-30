import { badRequest, invalidJson, serverError, validated } from "@/lib/http";
import { answerQuestion } from "@/lib/rag/answer";
import { AskRequestSchema, AskResponseSchema } from "@/lib/rag/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return invalidJson();
  }
  const parsed = AskRequestSchema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error);
  try {
    return validated(AskResponseSchema, await answerQuestion(parsed.data.question));
  } catch (err) {
    return serverError("POST /api/ask", err);
  }
}
