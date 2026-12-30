"use client";

import { useState } from "react";
import { ThinkingShimmer } from "@/components/agents/loading-states/thinking-shimmer";
import { Notice } from "@/components/Notice";
import { Button } from "@/components/motion/button/base";
import { Collapsible, CollapsibleContent, CollapsibleIndicator, CollapsibleTrigger } from "@/components/motion/collapsible";
import { Input } from "@/components/motion/input";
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
  answered: "border-border-strong bg-card",
  not_found: "border-warning/40 bg-warning/5",
  error: "border-destructive/40 bg-destructive/5",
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
      <header className="border-b border-border-strong px-4 py-3">
        <h1 className="text-base font-semibold">Air-Quality Sensor Assistant</h1>
        <p className="text-sm text-muted-foreground">
          Answers come only from the team&apos;s documents and cite their source.
        </p>
      </header>

      <form
        className="flex gap-2 border-b border-border-strong p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
      >
        <Input
          aria-label="Question"
          value={question}
          onChange={setQuestion}
          maxLength={500}
          placeholder="Ask about sensors, thresholds, procedures…"
          className="min-w-0 flex-1"
          classNames={{ field: "h-10 border-foreground/20", input: "text-sm" }}
        />
        <Button type="submit" disabled={busy || question.trim().length < 3}>
          {busy ? "Asking…" : "Ask"}
        </Button>
      </form>

      <div className="min-h-0 flex-1 space-y-4 overflow-auto p-3">
        {exchanges.length === 0 && (
          <div className="space-y-2 text-sm">
            <p className="text-muted-foreground">Try one of these:</p>
            {EXAMPLES.map((ex) => (
              <Button
                key={ex}
                variant="outline"
                onClick={() => void ask(ex)}
                className="h-auto w-full justify-start whitespace-normal rounded-xl border-border-strong px-4 py-2.5 text-left font-normal"
              >
                {ex}
              </Button>
            ))}
          </div>
        )}
        {exchanges.map((ex, i) => (
          <article key={exchanges.length - i} className="space-y-2 text-sm">
            <p className="font-medium">{ex.question}</p>
            {!ex.response && !ex.error && <p role="status"><ThinkingShimmer>Searching the documents…</ThinkingShimmer></p>}
            {ex.error && <Notice variant="destructive">{ex.error}</Notice>}
            {ex.response && <Answer response={ex.response} />}
          </article>
        ))}
      </div>
    </>
  );
}

function Answer({ response }: { response: AskResponse }) {
  return (
    <div className={`rounded-2xl border p-4 ${STATUS_STYLE[response.status]}`}>
      {response.status === "not_found" && (
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-warning">
          Not in the documents
        </p>
      )}
      <p>{response.answer}</p>

      {response.citations.length > 0 && (
        <ul className="mt-3 space-y-2">
          {response.citations.map((c, i) => (
            <li key={i} className="border-l-2 border-foreground/40 pl-3">
              <div className="font-medium">
                [{c.label}] {c.document} · {c.section}
              </div>
              <div className="text-muted-foreground">“{c.quote}”</div>
            </li>
          ))}
        </ul>
      )}

      <Collapsible className="mt-3 text-xs text-muted-foreground">
        <CollapsibleTrigger className="text-xs">
          {response.confidence ? `Confidence: ${response.confidence} · ` : ""}
          {response.retrieved.length} passages retrieved · {response.meta.provider}
          <CollapsibleIndicator />
        </CollapsibleTrigger>
        <CollapsibleContent contentClassName="pt-2">
        <ol className="space-y-0.5">
          {response.retrieved.map((r) => (
            <li key={r.label}>
              {r.label} · {r.document} · {r.section} ({r.score.toFixed(4)})
            </li>
          ))}
        </ol>
        {response.meta.note && <p className="mt-1">Note: {response.meta.note}</p>}
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
