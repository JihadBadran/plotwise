import { z } from "zod";

/** POST /api/ask request body. */
export const AskRequestSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, "question must be at least 3 characters")
    .max(500, "question must be at most 500 characters"),
});

/**
 * What the model is asked to return. Kept deliberately plain (no length or
 * pattern constraints) so it is valid for constrained decoding; the stricter
 * checks live in `groundAnswer`, where a failure can be handled gracefully.
 */
export const ModelAnswerSchema = z.object({
  found: z.boolean(),
  answer: z.string(),
  citations: z.array(
    z.object({
      passage: z.string(), // passage label, e.g. "P2"
      quote: z.string(), // verbatim supporting text from that passage
    }),
  ),
  confidence: z.enum(["high", "medium", "low"]),
});
export type ModelAnswer = z.infer<typeof ModelAnswerSchema>;

const CitationSchema = z.object({
  label: z.string(),
  document: z.string(),
  documentSlug: z.string(),
  section: z.string(),
  quote: z.string(),
});

/** POST /api/ask response body. */
export const AskResponseSchema = z.object({
  status: z.enum(["answered", "not_found", "error"]),
  answer: z.string(),
  citations: z.array(CitationSchema),
  confidence: z.enum(["high", "medium", "low"]).nullable(),
  retrieved: z.array(
    z.object({
      label: z.string(),
      document: z.string(),
      documentSlug: z.string(),
      section: z.string(),
      score: z.number(),
    }),
  ),
  meta: z.object({
    provider: z.string(),
    embedder: z.string(),
    droppedCitations: z.number().int().nonnegative(),
    note: z.string().nullable(),
  }),
});
export type AskResponse = z.infer<typeof AskResponseSchema>;
export type Citation = z.infer<typeof CitationSchema>;
