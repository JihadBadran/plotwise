"use client";

import { useState } from "react";
import type { AskResponse } from "@/lib/rag/schema";

const EXAMPLES = [
  "How often is the AQ-200 inlet filter replaced?",
  "When is a Red PM2.5 alert raised and who is notified?",
  "What caused the Kirkstall Road false alert?",
  "What is the warranty period for the AQ-350?",
];

interface Exchange {
  question: string;
  response?: AskResponse;
  error?: string;
}

const STATUS_STYLE: Record<AskResponse["status"], string> = {
  answered: "border-slate-200 bg-white",
  not_found: "border-amber-300 bg-amber-50",
  error: "border-red-300 bg-red-50",
};

export function AssistantPanel() {
  const [question, setQuestion] = useState("");
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [busy, setBusy] = useState(false);

  async function ask(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setBusy(true);
    setQuestion("");
    setExchanges((prev) => [{ question: q }, ...prev]);
    let update: Partial<Exchange>;
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const body = await res.json();
      update = res.ok
        ? { response: body as AskResponse }
        : {
            error:
              Object.values(body.error?.fields ?? {}).join(" ") ||
              body.error?.message ||
              "Request failed.",
          };
    } catch {
      update = { error: "Could not reach the server." };
    }
    setExchanges((prev) => prev.map((e, i) => (i === 0 ? { ...e, ...update } : e)));
    setBusy(false);
  }

  return (
    <>
      <header className="border-b border-slate-200 px-4 py-3">
        <h1 className="text-base font-semibold">Air-Quality Sensor Assistant</h1>
        <p className="text-sm text-slate-600">
          Answers come only from the team&apos;s documents and cite their source.
        </p>
      </header>

      <form
        className="flex gap-2 border-b border-slate-200 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
      >
        <label htmlFor="question" className="sr-only">
          Question
        </label>
        <input
          id="question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={500}
          placeholder="Ask about sensors, thresholds, procedures…"
          className="min-w-0 flex-1 rounded border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || question.trim().length < 3}
          className="rounded bg-blue-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {busy ? "Asking…" : "Ask"}
        </button>
      </form>

      <div className="min-h-0 flex-1 space-y-4 overflow-auto p-3">
        {exchanges.length === 0 && (
          <div className="space-y-2 text-sm">
            <p className="text-slate-600">Try one of these:</p>
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => void ask(ex)}
                className="block w-full rounded border border-slate-200 px-3 py-2 text-left hover:bg-slate-50"
              >
                {ex}
              </button>
            ))}
          </div>
        )}
        {exchanges.map((ex, i) => (
          <article key={exchanges.length - i} className="space-y-2 text-sm">
            <p className="font-medium">{ex.question}</p>
            {!ex.response && !ex.error && <p className="text-slate-500">Searching the documents…</p>}
            {ex.error && (
              <p className="rounded border border-red-300 bg-red-50 p-3 text-red-800">{ex.error}</p>
            )}
            {ex.response && <Answer response={ex.response} />}
          </article>
        ))}
      </div>
    </>
  );
}

function Answer({ response }: { response: AskResponse }) {
  return (
    <div className={`rounded border p-3 ${STATUS_STYLE[response.status]}`}>
      {response.status === "not_found" && (
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-800">
          Not in the documents
        </p>
      )}
      <p>{response.answer}</p>

      {response.citations.length > 0 && (
        <ul className="mt-3 space-y-2">
          {response.citations.map((c, i) => (
            <li key={i} className="border-l-2 border-blue-600 pl-2">
              <div className="font-medium">
                [{c.label}] {c.document} · {c.section}
              </div>
              <div className="text-slate-600">“{c.quote}”</div>
            </li>
          ))}
        </ul>
      )}

      <details className="mt-3 text-xs text-slate-600">
        <summary className="cursor-pointer">
          {response.confidence ? `Confidence: ${response.confidence} · ` : ""}
          {response.retrieved.length} passages retrieved · {response.meta.provider}
        </summary>
        <ol className="mt-1 space-y-0.5">
          {response.retrieved.map((r) => (
            <li key={r.label}>
              {r.label} · {r.document} · {r.section} ({r.score.toFixed(4)})
            </li>
          ))}
        </ol>
        {response.meta.note && <p className="mt-1">Note: {response.meta.note}</p>}
      </details>
    </div>
  );
}
