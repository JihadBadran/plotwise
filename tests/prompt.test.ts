import { describe, expect, it } from "vitest";
import { hashEmbedder, toVectorLiteral } from "@/lib/rag/embed";
import { stubModel } from "@/lib/rag/llm";
import { buildMessages, buildUserTurn, FEW_SHOTS } from "@/lib/rag/prompt";
import type { RetrievedChunk } from "@/lib/rag/retrieve";
import { AskRequestSchema, ModelAnswerSchema } from "@/lib/rag/schema";

const chunk = (title: string, section: string, content: string): RetrievedChunk => ({
  chunkId: 1,
  documentSlug: "d",
  documentTitle: title,
  docType: "manual",
  section,
  content,
  score: 1,
  similarity: null,
  keywordRank: 1,
  vectorRank: 1,
});

describe("prompt construction", () => {
  it("labels passages in rank order and puts the question last", () => {
    const text = buildUserTurn(
      [
        { documentTitle: "A", section: "S1", content: "first" },
        { documentTitle: "B", section: "S2", content: "second" },
      ],
      "What?",
    );
    expect(text.indexOf('label="P1" document="A" section="S1"')).toBeGreaterThan(-1);
    expect(text.indexOf('label="P2"')).toBeGreaterThan(text.indexOf('label="P1"'));
    expect(text.endsWith("<question>What?</question>")).toBe(true);
  });

  it("sends few-shot turns that themselves satisfy the output schema", () => {
    const messages = buildMessages([chunk("A", "S", "text")], "Q?");
    expect(messages).toHaveLength(FEW_SHOTS.length * 2 + 1);
    expect(messages.at(-1)?.role).toBe("user");
    for (const m of messages.filter((m) => m.role === "assistant")) {
      expect(ModelAnswerSchema.safeParse(JSON.parse(m.content)).success).toBe(true);
    }
    expect(FEW_SHOTS.some((s) => !s.answer.found)).toBe(true);
  });
});

describe("request validation", () => {
  it("trims and accepts a normal question", () => {
    expect(AskRequestSchema.parse({ question: "  How often?  " }).question).toBe("How often?");
  });
  it.each([[""], ["  a "], ["x".repeat(501)]])("rejects %j", (question) => {
    expect(AskRequestSchema.safeParse({ question }).success).toBe(false);
  });
  it("rejects a missing or non-string question", () => {
    expect(AskRequestSchema.safeParse({}).success).toBe(false);
    expect(AskRequestSchema.safeParse({ question: 42 }).success).toBe(false);
  });
});

describe("hash embedder", () => {
  it("is deterministic, 384-dimensional and unit length", async () => {
    const [a, b] = await hashEmbedder.embed(["inlet filter", "inlet filter"]);
    expect(a).toEqual(b);
    expect(a).toHaveLength(384);
    expect(Math.hypot(...a!)).toBeCloseTo(1, 6);
    expect(() => toVectorLiteral([1, 2])).toThrow(/384/);
  });
});

describe("stub model", () => {
  const passages = [chunk("AQ-200 Manual", "Routine maintenance", "Replace the inlet filter every 6 months. Replace the fan every 24 months.")];
  it("quotes the best matching sentence", async () => {
    const r = await stubModel.answer("How often should the inlet filter be replaced?", passages);
    expect(r).toMatchObject({ ok: true, output: { found: true, citations: [{ passage: "P1" }] } });
  });
  it("declines when the passages do not cover the question", async () => {
    const r = await stubModel.answer("What is the warranty period?", passages);
    expect(r).toMatchObject({ ok: true, output: { found: false, citations: [] } });
  });
});
