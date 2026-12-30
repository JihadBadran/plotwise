import { describe, expect, it } from "vitest";
import { chunkDocument, parseDocument } from "@/lib/rag/chunk";

const DOC = `---
title: Test Manual
type: manual
---

## First

Alpha one. Alpha two.

## Second

Beta paragraph.

Gamma paragraph.
`;

describe("parseDocument", () => {
  it("reads frontmatter and sections", () => {
    const doc = parseDocument(DOC);
    expect(doc.title).toBe("Test Manual");
    expect(doc.docType).toBe("manual");
    expect(doc.sections.map((s) => s.heading)).toEqual(["First", "Second"]);
  });

  it("rejects a document with no title", () => {
    expect(() => parseDocument("## Only\n\ntext")).toThrow(/title/);
  });
});

describe("chunkDocument", () => {
  it("keeps a short section as one chunk with stable ordinals", () => {
    const chunks = chunkDocument(parseDocument(DOC));
    expect(chunks).toEqual([
      { section: "First", ordinal: 0, content: "Alpha one. Alpha two." },
      { section: "Second", ordinal: 1, content: "Beta paragraph.\n\nGamma paragraph." },
    ]);
  });

  it("splits a long section on paragraph boundaries, never mid-paragraph", () => {
    const chunks = chunkDocument(parseDocument(DOC), 3);
    expect(chunks.map((c) => c.content)).toEqual([
      "Alpha one. Alpha two.",
      "Beta paragraph.",
      "Gamma paragraph.",
    ]);
    expect(chunks.every((c, i) => c.ordinal === i)).toBe(true);
  });
});
