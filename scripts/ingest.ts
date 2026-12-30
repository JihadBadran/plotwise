/**
 * Ingest corpus/*.md: parse → chunk → embed → store.
 * Idempotent: a document whose content hash and embedder are unchanged is
 * skipped; a changed one is replaced in a single transaction.
 */
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { closePool, getPool, query } from "../src/lib/db";
import { chunkDocument, parseDocument } from "../src/lib/rag/chunk";
import { getEmbedder, toVectorLiteral } from "../src/lib/rag/embed";

const CORPUS_DIR = path.resolve(process.cwd(), "corpus");

async function main() {
  const embedder = getEmbedder();
  const files = (await readdir(CORPUS_DIR)).filter((f) => f.endsWith(".md")).sort();
  // An empty folder is a broken setup, and the cleanup below would delete everything.
  if (files.length === 0) throw new Error(`no .md files found in ${CORPUS_DIR}`);
  let chunkTotal = 0;

  for (const file of files) {
    const slug = file.replace(/\.md$/, "");
    const raw = await readFile(path.join(CORPUS_DIR, file), "utf8");
    const hash = createHash("sha256").update(raw).digest("hex");

    const existing = await query<{ content_hash: string; embedder: string | null }>(
      `SELECT d.content_hash, (SELECT c.embedder FROM chunks c WHERE c.document_id = d.id LIMIT 1) AS embedder
       FROM documents d WHERE d.slug = $1`,
      [slug],
    );
    if (existing[0]?.content_hash === hash && existing[0].embedder === embedder.name) {
      console.log(`unchanged  ${slug}`);
      continue;
    }

    const doc = parseDocument(raw);
    const chunks = chunkDocument(doc);
    // The title and section are embedded with the text so a chunk such as
    // "Replace the filter every 6 months" stays tied to its sensor model.
    const vectors = await embedder.embed(
      chunks.map((c) => `${doc.title}. ${c.section}. ${c.content}`),
    );

    const client = await getPool().connect();
    try {
      await client.query("BEGIN");
      await client.query("DELETE FROM documents WHERE slug = $1", [slug]);
      const inserted = await client.query<{ id: number }>(
        `INSERT INTO documents (slug, title, doc_type, source_path, content_hash)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [slug, doc.title, doc.docType, `corpus/${file}`, hash],
      );
      const documentId = inserted.rows[0]!.id;
      for (const [i, chunk] of chunks.entries()) {
        await client.query(
          `INSERT INTO chunks (document_id, section, ordinal, content, embedding, embedder)
           VALUES ($1, $2, $3, $4, $5::vector, $6)`,
          [documentId, chunk.section, chunk.ordinal, chunk.content, toVectorLiteral(vectors[i]!), embedder.name],
        );
      }
      await client.query("COMMIT");
      chunkTotal += chunks.length;
      console.log(`ingested   ${slug} (${chunks.length} chunks)`);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  // Drop documents whose file is gone, so they can no longer be cited.
  const removed = await query<{ slug: string }>(
    "DELETE FROM documents WHERE slug <> ALL($1::text[]) RETURNING slug",
    [files.map((f) => f.replace(/\.md$/, ""))],
  );
  for (const { slug } of removed) console.log(`removed    ${slug}`);
  console.log(
    `done: ${files.length} documents, ${chunkTotal} chunks written, ${removed.length} removed, embedder=${embedder.name}`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closePool);
