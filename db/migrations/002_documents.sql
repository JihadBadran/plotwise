-- Document store for retrieval: one row per source document, one per chunk.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE documents (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug         text NOT NULL UNIQUE,
  title        text NOT NULL,
  doc_type     text NOT NULL,
  source_path  text NOT NULL,
  content_hash text NOT NULL
);

CREATE TABLE chunks (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  document_id integer NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
  section     text NOT NULL,
  ordinal     integer NOT NULL,           -- position within the document
  content     text NOT NULL,
  -- Keyword side of hybrid retrieval. Section heading is weighted above body.
  tsv         tsvector GENERATED ALWAYS AS (
                setweight(to_tsvector('english', section), 'A') ||
                setweight(to_tsvector('english', content), 'B')
              ) STORED,
  -- Semantic side: 384-dim sentence embedding, L2-normalised.
  embedding   vector(384) NOT NULL,
  embedder    text NOT NULL,              -- which embedder produced the vector
  UNIQUE (document_id, ordinal)
);

CREATE INDEX chunks_tsv_gin ON chunks USING gin (tsv);
CREATE INDEX chunks_embedding_hnsw ON chunks USING hnsw (embedding vector_cosine_ops);
