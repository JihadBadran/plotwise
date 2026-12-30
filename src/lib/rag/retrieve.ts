/**
 * Hybrid retrieval: Postgres full-text search and pgvector similarity, fused
 * with reciprocal rank fusion (RRF) in one SQL statement.
 *
 * Why both: the corpus is full of exact tokens (model numbers, flag names,
 * thresholds) that keyword search finds reliably, while staff phrase questions
 * loosely ("how often do I swap the filter"), which embeddings handle better.
 * RRF needs no score calibration between the two.
 */
import { query } from "../db";
import { getEmbedder, toVectorLiteral } from "./embed";

export interface RetrievedChunk {
  chunkId: number;
  documentSlug: string;
  documentTitle: string;
  docType: string;
  section: string;
  content: string;
  score: number; // fused RRF score
  similarity: number | null; // cosine similarity, when the vector arm matched
  keywordRank: number | null;
  vectorRank: number | null;
}

const HYBRID_SQL = `
WITH q AS (
  -- plainto_tsquery ANDs every term, which is too strict for a natural
  -- language question; rewrite to OR and let ranking do the work.
  SELECT replace(plainto_tsquery('english', $1)::text, '&', '|')::tsquery AS tsq
),
kw AS (
  SELECT c.id,
         row_number() OVER (ORDER BY ts_rank_cd(c.tsv, q.tsq) DESC, c.id) AS rank
  FROM chunks c, q
  WHERE c.tsv @@ q.tsq
  ORDER BY rank
  LIMIT $3
),
vec AS (
  SELECT c.id,
         row_number() OVER (ORDER BY c.embedding <=> $2::vector, c.id) AS rank,
         1 - (c.embedding <=> $2::vector) AS similarity
  FROM chunks c
  ORDER BY c.embedding <=> $2::vector, c.id
  LIMIT $3
),
fused AS (
  SELECT id, sum(1.0 / (60 + rank)) AS score
  FROM (SELECT id, rank FROM kw UNION ALL SELECT id, rank FROM vec) arms
  GROUP BY id
)
SELECT c.id            AS chunk_id,
       d.slug          AS document_slug,
       d.title         AS document_title,
       d.doc_type      AS doc_type,
       c.section       AS section,
       c.content       AS content,
       f.score::float8 AS score,
       vec.similarity::float8 AS similarity,
       kw.rank::int    AS keyword_rank,
       vec.rank::int   AS vector_rank
FROM fused f
JOIN chunks c    ON c.id = f.id
JOIN documents d ON d.id = c.document_id
LEFT JOIN kw  ON kw.id = f.id
LEFT JOIN vec ON vec.id = f.id
ORDER BY f.score DESC, c.id
LIMIT $4`;

interface Row {
  chunk_id: number;
  document_slug: string;
  document_title: string;
  doc_type: string;
  section: string;
  content: string;
  score: number;
  similarity: number | null;
  keyword_rank: number | null;
  vector_rank: number | null;
}

export async function retrieve(
  question: string,
  { topK = 6, candidatesPerArm = 12 }: { topK?: number; candidatesPerArm?: number } = {},
): Promise<RetrievedChunk[]> {
  const [embedding] = await getEmbedder().embed([question]);
  if (!embedding) throw new Error("embedder returned no vector");
  const rows = await query<Row>(HYBRID_SQL, [
    question,
    toVectorLiteral(embedding),
    candidatesPerArm,
    topK,
  ]);
  return rows.map((r) => ({
    chunkId: r.chunk_id,
    documentSlug: r.document_slug,
    documentTitle: r.document_title,
    docType: r.doc_type,
    section: r.section,
    content: r.content,
    score: r.score,
    similarity: r.similarity,
    keywordRank: r.keyword_rank,
    vectorRank: r.vector_rank,
  }));
}
