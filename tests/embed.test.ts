import { afterEach, describe, expect, it, vi } from "vitest";

const pipeline = vi.fn();
vi.mock("@huggingface/transformers", () => ({ pipeline, env: {} }));

afterEach(() => vi.unstubAllEnvs());

describe("local embedder", () => {
  it("loads the model again after a failed load", async () => {
    vi.stubEnv("EMBEDDINGS", "local");
    vi.resetModules();
    pipeline
      .mockRejectedValueOnce(new Error("download failed"))
      .mockResolvedValue(async () => ({ tolist: () => [[1, 0]] }));
    const { getEmbedder } = await import("@/lib/rag/embed");

    await expect(getEmbedder().embed(["a"])).rejects.toThrow("download failed");
    await expect(getEmbedder().embed(["a"])).resolves.toEqual([[1, 0]]);
  });
});
