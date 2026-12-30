/**
 * Run the evaluation set through the real pipeline (retrieval, prompt, model,
 * validation, grounding) and report refusal behaviour, correctness, citation
 * accuracy and retrieval hit rate. Writes eval/results-<provider>.{md,json}.
 *
 * Scoring is automatic and deliberately simple:
 *  - correctness: the answer contains every required fact (keyword groups);
 *  - citation accuracy: share of citations pointing at an expected section;
 *  - refusal: unanswerable questions must come back as not_found.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { closePool } from "../src/lib/db";
import { answerQuestion } from "../src/lib/rag/answer";
import { getAnswerModel } from "../src/lib/rag/llm";
import { AskSelectionSchema } from "../src/lib/rag/schema";
import { selectionPassages } from "../src/lib/rag/selection";

const QuestionSchema = z.object({
  id: z.string(),
  question: z.string(),
  answerable: z.boolean(),
  expected: z.array(z.object({ doc: z.string(), section: z.string() })).default([]),
  mustInclude: z.array(z.array(z.string())).default([]),
  note: z.string().optional(),
  // A map selection sent with the question, as the page would send it.
  selection: AskSelectionSchema.optional(),
});

const pct = (n: number, d: number) => (d === 0 ? "n/a" : `${((100 * n) / d).toFixed(0)}% (${n}/${d})`);

async function main() {
  const questions = z
    .array(QuestionSchema)
    .parse(JSON.parse(await readFile(path.resolve("eval/questions.json"), "utf8")));
  const model = getAnswerModel();
  const rows = [];

  for (const q of questions) {
    const extra = await selectionPassages(q.selection);
    if (!extra) throw new Error(`${q.id}: the selection has an invalid area`);
    const res = await answerQuestion(q.question, { model, extra });
    const isExpected = (slug: string, section: string) =>
      q.expected.some((e) => e.doc === slug && e.section === section);
    const answerText = res.answer.toLowerCase();
    const citedCorrect = res.citations.filter((c) => isExpected(c.documentSlug, c.section)).length;
    rows.push({
      id: q.id,
      question: q.question,
      answerable: q.answerable,
      status: res.status,
      retrievalHit: q.answerable && res.retrieved.some((r) => isExpected(r.documentSlug, r.section)),
      correct:
        q.answerable &&
        res.status === "answered" &&
        q.mustInclude.every((group) => group.some((k) => answerText.includes(k.toLowerCase()))),
      citations: res.citations.length,
      citedCorrect,
      dropped: res.meta.droppedCitations,
      answer: res.answer,
      cited: res.citations.map((c) => `${c.documentSlug} › ${c.section}`),
      note: res.meta.note,
    });
    console.log(`${q.id} ${res.status.padEnd(9)} ${q.question}`);
  }

  const answerable = rows.filter((r) => r.answerable);
  const unanswerable = rows.filter((r) => !r.answerable);
  const answered = answerable.filter((r) => r.status === "answered");
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const summary = {
    provider: model.name,
    embedder: process.env.EMBEDDINGS ?? "local",
    questions: rows.length,
    retrievalHit: pct(answerable.filter((r) => r.retrievalHit).length, answerable.length),
    correctness: pct(answerable.filter((r) => r.correct).length, answerable.length),
    citationAccuracy: pct(sum(answered.map((r) => r.citedCorrect)), sum(answered.map((r) => r.citations))),
    answersWithCorrectCitation: pct(answered.filter((r) => r.citedCorrect > 0).length, answerable.length),
    correctRefusals: pct(unanswerable.filter((r) => r.status === "not_found").length, unanswerable.length),
    falseRefusals: pct(answerable.filter((r) => r.status === "not_found").length, answerable.length),
    errors: rows.filter((r) => r.status === "error").length,
    citationsDroppedByGrounding: sum(rows.map((r) => r.dropped)),
  };

  const tick = (b: boolean) => (b ? "yes" : "NO");
  const md = [
    `# Evaluation results: ${summary.provider}`,
    "",
    `Embedder: \`${summary.embedder}\`. ${rows.length} questions (${answerable.length} answerable, ${unanswerable.length} unanswerable).`,
    "",
    "| Metric | Result |",
    "| --- | --- |",
    `| Retrieval hit (expected section in top-k) | ${summary.retrievalHit} |`,
    `| Correctness (answerable, all required facts present) | ${summary.correctness} |`,
    `| Citation accuracy (citations pointing at an expected section) | ${summary.citationAccuracy} |`,
    `| Answerable questions with at least one correct citation | ${summary.answersWithCorrectCitation} |`,
    `| Correct refusals (unanswerable declined) | ${summary.correctRefusals} |`,
    `| False refusals (answerable declined) | ${summary.falseRefusals} |`,
    `| Errors | ${summary.errors} |`,
    `| Citations removed by the grounding check | ${summary.citationsDroppedByGrounding} |`,
    "",
    "| id | answerable | status | retrieved | correct | citations ok | answer |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map(
      (r) =>
        `| ${r.id} | ${r.answerable ? "yes" : "no"} | ${r.status} | ${r.answerable ? tick(r.retrievalHit) : "-"} | ${
          r.answerable ? tick(r.correct) : tick(r.status === "not_found")
        } | ${r.citations ? `${r.citedCorrect}/${r.citations}` : "-"} | ${r.answer.replace(/\|/g, "\\|")} |`,
    ),
    "",
  ].join("\n");

  const slug = summary.provider.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  await writeFile(path.resolve(`eval/results-${slug}.md`), md);
  await writeFile(path.resolve(`eval/results-${slug}.json`), JSON.stringify({ summary, rows }, null, 2));
  console.log("\n" + JSON.stringify(summary, null, 2));
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closePool);
