/**
 * Text embeddings behind a small interface so ingestion and querying are
 * guaranteed to use the same model.
 *
 *  - "local": all-MiniLM-L6-v2 run in-process with ONNX (no API key, ~90 MB
 *    download on first use, cached on disk).
 *  - "hash":  deterministic feature hashing. Not semantic; exists so unit tests
 *    and CI can run with no network. Never the default.
 */
import { createHash } from "node:crypto";

export const EMBEDDING_DIMENSIONS = 384;

export interface Embedder {
  readonly name: string;
  embed(texts: string[]): Promise<number[][]>;
}

function l2normalise(v: number[]): number[] {
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / norm);
}

export const hashEmbedder: Embedder = {
  name: "hash-384",
  async embed(texts) {
    return texts.map((text) => {
      const v = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
      for (const token of text.toLowerCase().match(/[a-z0-9.]+/g) ?? []) {
        const digest = createHash("sha1").update(token).digest();
        const bucket = digest.readUInt16BE(0) % EMBEDDING_DIMENSIONS;
        const sign = (digest[2] ?? 0) & 1 ? 1 : -1;
        v[bucket] = (v[bucket] ?? 0) + sign;
      }
      return l2normalise(v);
    });
  },
};

const LOCAL_MODEL = "Xenova/all-MiniLM-L6-v2";
type Extractor = (
  texts: string[],
  options: { pooling: "mean"; normalize: boolean },
) => Promise<{ tolist(): number[][] }>;
let extractorPromise: Promise<Extractor> | null = null;

const localEmbedder: Embedder = {
  name: "all-MiniLM-L6-v2",
  async embed(texts) {
    extractorPromise ??= (async () => {
      const { pipeline, env } = await import("@huggingface/transformers");
      if (process.env.MODEL_CACHE_DIR) env.cacheDir = process.env.MODEL_CACHE_DIR;
      return (await pipeline("feature-extraction", LOCAL_MODEL)) as unknown as Extractor;
    })().catch((err) => {
      // Do not keep a failed load: the next call tries again.
      extractorPromise = null;
      throw err;
    });
    const extractor = await extractorPromise;
    const output = await extractor(texts, { pooling: "mean", normalize: true });
    return output.tolist();
  },
};

export function getEmbedder(): Embedder {
  const choice = process.env.EMBEDDINGS || "local";
  if (choice === "local") return localEmbedder;
  if (choice === "hash") return hashEmbedder;
  throw new Error(`unknown EMBEDDINGS value "${choice}" (expected "local" or "hash")`);
}

/** pgvector text literal, e.g. "[0.1,0.2]". Bound as a parameter, cast in SQL. */
export function toVectorLiteral(v: number[]): string {
  if (v.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(`expected ${EMBEDDING_DIMENSIONS} dimensions, got ${v.length}`);
  }
  return `[${v.join(",")}]`;
}
