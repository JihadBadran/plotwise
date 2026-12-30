import { describe, expect, it } from "vitest";
import { groundAnswer } from "@/lib/rag/answer";
import type { RetrievedChunk } from "@/lib/rag/retrieve";

const passage = (n: number, content: string): RetrievedChunk => ({
  chunkId: n,
  documentSlug: `doc-${n}`,
  documentTitle: `Doc ${n}`,
  docType: "manual",
  section: `Section ${n}`,
  content,
  score: 1 / n,
  similarity: null,
  keywordRank: n,
  vectorRank: n,
});

const PASSAGES = [
  passage(1, "Replace the inlet filter every 6 months, or sooner near construction work."),
  passage(2, "A Red alert is raised when it exceeds 55 µg/m³."),
];

describe("groundAnswer", () => {
  it("accepts an answer whose citation quotes a retrieved passage", () => {
    const g = groundAnswer(
      {
        found: true,
        answer: "Every 6 months [P1].",
        citations: [{ passage: "P1", quote: "Replace the inlet  filter every 6 months" }],
        confidence: "high",
      },
      PASSAGES,
    );
    expect(g.status).toBe("answered");
    expect(g.citations).toEqual([
      expect.objectContaining({ label: "P1", document: "Doc 1", section: "Section 1" }),
    ]);
    expect(g.confidence).toBe("high");
  });

  it("downgrades to not_found when the quote is not in the passage", () => {
    const g = groundAnswer(
      {
        found: true,
        answer: "Every 3 months [P1].",
        citations: [{ passage: "P1", quote: "Replace the inlet filter every 3 months" }],
        confidence: "high",
      },
      PASSAGES,
    );
    expect(g.status).toBe("not_found");
    expect(g.citations).toEqual([]);
    expect(g.droppedCitations).toBe(1);
  });

  it("drops a citation to a passage that was never retrieved and lowers confidence", () => {
    const g = groundAnswer(
      {
        found: true,
        answer: "Above 55 µg/m³ [P2], per policy [P9].",
        citations: [
          { passage: "P2", quote: "A Red alert is raised when it exceeds 55 µg/m³." },
          { passage: "P9", quote: "A Red alert is raised when it exceeds 55 µg/m³." },
        ],
        confidence: "high",
      },
      PASSAGES,
    );
    expect(g.status).toBe("answered");
    expect(g.citations.map((c) => c.label)).toEqual(["P2"]);
    expect(g.answer).toBe("Above 55 µg/m³ [P2], per policy.");
    expect(g.confidence).toBe("low");
  });

  it("refuses an answer that claims to be found but cites nothing", () => {
    const g = groundAnswer(
      { found: true, answer: "Probably yearly.", citations: [], confidence: "medium" },
      PASSAGES,
    );
    expect(g.status).toBe("not_found");
  });

  it("passes a model refusal through with no citations", () => {
    const g = groundAnswer(
      { found: false, answer: "The documents do not state the warranty.", citations: [], confidence: "high" },
      PASSAGES,
    );
    expect(g).toMatchObject({ status: "not_found", citations: [] });
    expect(g.answer).toMatch(/warranty/);
  });

  it.each([
    ["a string", "not json at all"],
    ["null", null],
    ["a missing field", { found: true, answer: "x" }],
    ["a wrong type", { found: "yes", answer: "x", citations: [], confidence: "high" }],
    ["an unknown confidence", { found: true, answer: "x", citations: [], confidence: "certain" }],
  ])("returns a safe error for %s", (_label, output) => {
    const g = groundAnswer(output, PASSAGES);
    expect(g.status).toBe("error");
    expect(g.citations).toEqual([]);
  });
});
