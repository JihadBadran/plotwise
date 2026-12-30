/**
 * The RAG pipeline: retrieve → prompt → model → validate → ground.
 *
 * `groundAnswer` is the safety net. The model's JSON is treated as untrusted:
 * it is re-validated with Zod, and every citation must (a) point at a passage
 * that was actually retrieved and (b) quote text that really appears in it.
 * An "answer" with no surviving citation is downgraded to not_found, so an
 * uncited claim never reaches the user.
 */
import { getEmbedder } from "./embed";
import { getAnswerModel, type AnswerModel } from "./llm";
import { passageLabel } from "./prompt";
import { retrieve, type RetrievedChunk } from "./retrieve";
import { ModelAnswerSchema, type AskResponse, type Citation } from "./schema";

const NOT_FOUND_TEXT = "The documents do not contain an answer to this question.";

const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, " ")
    .replace(/^[\s"'.…]+|[\s"'.…]+$/g, "");

export interface Grounded {
  status: "answered" | "not_found" | "error";
  answer: string;
  citations: Citation[];
  confidence: "high" | "medium" | "low" | null;
  droppedCitations: number;
  note: string | null;
}

export function groundAnswer(output: unknown, passages: RetrievedChunk[]): Grounded {
  const parsed = ModelAnswerSchema.safeParse(output);
  if (!parsed.success) {
    return {
      status: "error",
      answer: "The assistant produced a response that failed validation, so it was discarded.",
      citations: [],
      confidence: null,
      droppedCitations: 0,
      note: `schema validation failed: ${parsed.error.issues[0]?.message ?? "invalid output"}`,
    };
  }
  const model = parsed.data;

  if (!model.found) {
    return {
      status: "not_found",
      answer: model.answer.trim() || NOT_FOUND_TEXT,
      citations: [],
      confidence: model.confidence,
      droppedCitations: model.citations.length,
      note: null,
    };
  }

  const byLabel = new Map(passages.map((p, i) => [passageLabel(i), p] as const));
  const citations: Citation[] = [];
  const seen = new Set<string>();
  let dropped = 0;
  for (const c of model.citations) {
    const label = c.passage.trim().replace(/^\[|\]$/g, "");
    const passage = byLabel.get(label);
    const quote = normalise(c.quote);
    if (!passage || quote.length < 8 || !normalise(passage.content).includes(quote)) {
      dropped += 1;
      continue;
    }
    const key = `${label}:${quote}`;
    if (seen.has(key)) continue;
    seen.add(key);
    citations.push({
      label,
      document: passage.documentTitle,
      documentSlug: passage.documentSlug,
      section: passage.section,
      quote: c.quote.trim(),
    });
  }

  if (citations.length === 0) {
    return {
      status: "not_found",
      answer: NOT_FOUND_TEXT,
      citations: [],
      confidence: null,
      droppedCitations: dropped,
      note: "the model answered but none of its citations could be verified against the retrieved passages",
    };
  }

  // Inline markers must refer to a verified citation; strip any that do not.
  const valid = new Set(citations.map((c) => c.label));
  const answer = model.answer
    .replace(/\[(P\d+)\]/g, (marker, label: string) => (valid.has(label) ? marker : ""))
    .replace(/\s+([.,;])/g, "$1")
    .replace(/ {2,}/g, " ")
    .trim();

  return {
    status: "answered",
    answer,
    citations,
    // An answer that lost citations is no longer as well supported as claimed.
    confidence: dropped > 0 ? "low" : model.confidence,
    droppedCitations: dropped,
    note: dropped > 0 ? `${dropped} citation(s) failed verification and were removed` : null,
  };
}

export async function answerQuestion(
  question: string,
  deps: { model?: AnswerModel; topK?: number; extra?: RetrievedChunk[] } = {},
): Promise<AskResponse> {
  const model = deps.model ?? getAnswerModel();
  const embedder = getEmbedder().name;
  // The map selection goes after the documents, so document labels do not move.
  const passages = [...(await retrieve(question, { topK: deps.topK })), ...(deps.extra ?? [])];
  const retrieved = passages.map((p, i) => ({
    label: passageLabel(i),
    document: p.documentTitle,
    documentSlug: p.documentSlug,
    section: p.section,
    score: p.score,
  }));
  const meta = (droppedCitations: number, note: string | null) => ({
    provider: model.name,
    embedder,
    droppedCitations,
    note,
  });

  if (passages.length === 0) {
    // Nothing to ground on: decline without spending a model call.
    return {
      status: "not_found",
      answer: NOT_FOUND_TEXT,
      citations: [],
      confidence: null,
      retrieved,
      meta: meta(0, "no passages were retrieved"),
    };
  }

  const result = await model.answer(question, passages);
  if (!result.ok) {
    return {
      status: "error",
      answer: "The assistant could not produce an answer. The retrieved passages are listed below.",
      citations: [],
      confidence: null,
      retrieved,
      meta: meta(0, result.reason),
    };
  }

  const grounded = groundAnswer(result.output, passages);
  return {
    status: grounded.status,
    answer: grounded.answer,
    citations: grounded.citations,
    confidence: grounded.confidence,
    retrieved,
    meta: meta(grounded.droppedCitations, grounded.note),
  };
}
