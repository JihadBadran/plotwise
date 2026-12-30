/**
 * Answer models. Each returns *unvalidated* output (`unknown`): validation and
 * grounding happen in one place, in answer.ts, whichever model produced it.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { buildMessages, passageLabel, SYSTEM_PROMPT } from "./prompt";
import type { RetrievedChunk } from "./retrieve";
import { ModelAnswerSchema } from "./schema";

export type ModelResult =
  | { ok: true; output: unknown }
  | { ok: false; reason: string };

export interface AnswerModel {
  readonly name: string;
  answer(question: string, passages: RetrievedChunk[]): Promise<ModelResult>;
}

const DEFAULT_MODEL = "claude-opus-5-6";

function anthropicModel(): AnswerModel {
  const model = process.env.LLM_MODEL || DEFAULT_MODEL;
  const client = new Anthropic();
  return {
    name: `anthropic:${model}`,
    async answer(question, passages) {
      try {
        const response = await client.messages.parse({
          model,
          max_tokens: 4000,
          system: SYSTEM_PROMPT,
          messages: buildMessages(passages, question),
          output_config: {
            // Short extractive answers from a handful of passages.
            effort: "low",
            format: zodOutputFormat(ModelAnswerSchema),
          },
        });
        if (response.stop_reason !== "end_turn") {
          return { ok: false, reason: `model stopped with "${response.stop_reason}"` };
        }
        return { ok: true, output: response.parsed_output };
      } catch (err) {
        if (err instanceof Anthropic.AuthenticationError) {
          return { ok: false, reason: "the Anthropic API key was rejected" };
        }
        if (err instanceof Anthropic.RateLimitError) {
          return { ok: false, reason: "the model is rate limited; try again shortly" };
        }
        if (err instanceof Anthropic.APIConnectionError) {
          return { ok: false, reason: "could not reach the model API" };
        }
        if (err instanceof Anthropic.APIError) {
          return { ok: false, reason: `model API error (${err.status ?? "unknown status"})` };
        }
        // parse() throws on truncated or malformed JSON.
        return { ok: false, reason: "the model returned output that could not be parsed" };
      }
    },
  };
}

const STOPWORDS = new Set(
  "a an and are as at be by do does for from how i if in is it of on or that the this to was what when which who why will with long many much often should must can need needs".split(
    " ",
  ),
);
const terms = (s: string) =>
  (s.toLowerCase().match(/[a-z0-9.-]+/g) ?? [])
    .map((t) => t.replace(/[.-]+$/, "").replace(/(ing|ed|es|s)$/, ""))
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));

/**
 * No-API-key fallback: picks the single retrieved sentence that covers the
 * most question terms and declines when coverage is weak. It cannot combine
 * passages or rephrase, and it is reported as "stub" everywhere it is used.
 */
export const stubModel: AnswerModel = {
  name: "stub:extractive",
  async answer(question, passages) {
    const wanted = new Set(terms(question));
    let best = { coverage: 0, sentence: "", label: "" };
    passages.forEach((p, i) => {
      const context = new Set(terms(`${p.documentTitle} ${p.section}`));
      for (const sentence of p.content.split(/(?<=[.!?])\s+/)) {
        const have = new Set(terms(sentence));
        let hits = 0;
        for (const t of wanted) if (have.has(t) || context.has(t)) hits += have.has(t) ? 1 : 0.5;
        const coverage = wanted.size ? hits / wanted.size : 0;
        if (coverage > best.coverage) best = { coverage, sentence, label: passageLabel(i) };
      }
    });
    if (best.coverage < 0.6) {
      return {
        ok: true,
        output: {
          found: false,
          answer: "The documents do not contain an answer to this question.",
          citations: [],
          confidence: "low",
        },
      };
    }
    return {
      ok: true,
      output: {
        found: true,
        answer: `${best.sentence} [${best.label}]`,
        citations: [{ passage: best.label, quote: best.sentence }],
        confidence: "low",
      },
    };
  },
};

export function getAnswerModel(): AnswerModel {
  const provider =
    process.env.LLM_PROVIDER || (process.env.ANTHROPIC_API_KEY ? "anthropic" : "stub");
  if (provider === "anthropic") return anthropicModel();
  if (provider === "stub") return stubModel;
  throw new Error(`unknown LLM_PROVIDER "${provider}" (expected "anthropic" or "stub")`);
}
