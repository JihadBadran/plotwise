import { afterEach, describe, expect, it, vi } from "vitest";
import { getAnswerModel, openRouterModel } from "@/lib/rag/llm";

const ANSWER = { found: false, answer: "Not covered.", citations: [], confidence: "high" };
const reply = (status: number, body: unknown) => {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};
const completion = (content: string, finish_reason = "stop") => ({ choices: [{ finish_reason, message: { content } }] });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("openRouterModel", () => {
  it("asks a free model for schema-bound JSON and returns it parsed", async () => {
    const fetchMock = reply(200, completion(JSON.stringify(ANSWER)));
    expect(await openRouterModel("k").answer("Question?", [])).toEqual({ ok: true, output: ANSWER });

    const [url, init] = fetchMock.mock.calls[0]!;
    const sent = JSON.parse(init.body as string);
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(sent.model).toMatch(/:free$/);
    expect(sent.messages[0].role).toBe("system");
    expect(sent.response_format.json_schema.schema.required).toEqual(["found", "answer", "citations", "confidence"]);
    expect(sent.provider.require_parameters).toBe(true);
  });

  it.each([
    [400, {}, "model may be unavailable"],
    [401, {}, "key was rejected"],
    [404, {}, "set LLM_MODEL"],
    [429, {}, "limit is used up"],
    [503, {}, "OpenRouter error (503)"],
    [200, { error: { code: 502 } }, "unexpected response"],
    [200, completion("not json"), "could not be parsed"],
    [200, completion("{", "length"), 'stopped with "length"'],
  ])("reports status %i as a failure, not an answer", async (status, body, reason) => {
    reply(status, body);
    const result = await openRouterModel("k").answer("Question?", []);
    expect(result).toEqual({ ok: false, reason: expect.stringContaining(reason) });
  });
});

describe("getAnswerModel", () => {
  it.each([
    ["", "", "stub:extractive"],
    ["", "o", "openrouter:z-ai/glm-5.3:free"],
    ["a", "o", "anthropic:claude-sonnet-5-6"],
  ])("with Anthropic key %j and OpenRouter key %j uses %s", (anthropic, openrouter, name) => {
    vi.stubEnv("LLM_PROVIDER", "");
    vi.stubEnv("LLM_MODEL", "");
    vi.stubEnv("ANTHROPIC_API_KEY", anthropic);
    vi.stubEnv("OPENROUTER_API_KEY", openrouter);
    expect(getAnswerModel().name).toBe(name);
  });
});
