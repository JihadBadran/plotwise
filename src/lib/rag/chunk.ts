/**
 * Markdown → chunks. Pure functions, no I/O.
 *
 * The corpus is written as short "## Section" blocks, so the section is the
 * natural retrieval unit: it is what a person would cite. A section is only
 * split further when it is long, and then on paragraph boundaries so a chunk
 * never starts mid-sentence.
 */

export interface ParsedDocument {
  title: string;
  docType: string;
  sections: { heading: string; body: string }[];
}

export interface Chunk {
  section: string;
  ordinal: number;
  content: string;
}

const FRONTMATTER = /^---\n([\s\S]*?)\n---\n?/;

export function parseDocument(markdown: string): ParsedDocument {
  const text = markdown.replace(/\r\n/g, "\n");
  const fm = FRONTMATTER.exec(text);
  const meta: Record<string, string> = {};
  if (fm?.[1]) {
    for (const line of fm[1].split("\n")) {
      const idx = line.indexOf(":");
      if (idx > 0) meta[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
  }
  const body = fm ? text.slice(fm[0].length) : text;

  const sections: ParsedDocument["sections"] = [];
  let current: { heading: string; lines: string[] } | null = null;
  for (const line of body.split("\n")) {
    const h = /^##\s+(.+?)\s*$/.exec(line);
    if (h?.[1]) {
      if (current) sections.push({ heading: current.heading, body: current.lines.join("\n").trim() });
      current = { heading: h[1], lines: [] };
    } else if (current) {
      current.lines.push(line);
    } else if (line.trim() && !line.startsWith("# ")) {
      // Text before the first heading still needs a home.
      current = { heading: "Introduction", lines: [line] };
    }
  }
  if (current) sections.push({ heading: current.heading, body: current.lines.join("\n").trim() });

  if (!meta.title) throw new Error("document is missing a `title` in its frontmatter");
  return {
    title: meta.title,
    docType: meta.type ?? "document",
    sections: sections.filter((s) => s.body.length > 0),
  };
}

const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;

export function chunkDocument(doc: ParsedDocument, maxWords = 180): Chunk[] {
  const chunks: Chunk[] = [];
  for (const section of doc.sections) {
    const paragraphs = section.body.split(/\n{2,}/).map((p) => p.replace(/\s+/g, " ").trim());
    let buffer: string[] = [];
    const flush = () => {
      if (buffer.length === 0) return;
      chunks.push({ section: section.heading, ordinal: chunks.length, content: buffer.join("\n\n") });
      buffer = [];
    };
    for (const paragraph of paragraphs) {
      if (!paragraph) continue;
      if (buffer.length > 0 && wordCount(buffer.join(" ")) + wordCount(paragraph) > maxWords) flush();
      buffer.push(paragraph);
    }
    flush();
  }
  return chunks;
}
