"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import Link from "next/link";
import { useEffect, useMemo } from "react";
import Markdown from "react-markdown";
import type { AgentDocument, AgentUIMessage } from "@/lib/agent";
import { describeProfile } from "@/lib/profile";
import type { Run } from "@/lib/runs";

/** Rendered inside the destination Stage; everything here sits in its Final Report panel. */
export function Result({ run }: { run: Run }) {
  return run.answer ? <Answer run={run} messages={[run.answer]} working={false} /> : <StreamingAnswer run={run} />;
}

/** First visit: ask the agent for this run. The server stores the answer when the stream ends. */
function StreamingAnswer({ run }: { run: Run }) {
  const transport = useMemo(
    () => new DefaultChatTransport<AgentUIMessage>({ api: "/api/agent", body: { runId: run.id } }),
    [run.id],
  );
  const { messages, sendMessage, setMessages, status, error } = useChat<AgentUIMessage>({ id: run.id, transport });

  // useChat aborts the in-flight request when this component unmounts, which
  // React Strict Mode does once on mount in dev. Clear the aborted attempt in
  // cleanup so the remount sends again instead of showing an empty result.
  useEffect(() => {
    void sendMessage({ text: "start" });
    return () => setMessages([]);
  }, [sendMessage, setMessages]);

  const working = status === "submitted" || status === "streaming";

  return <Answer run={run} messages={messages} working={working} error={error?.message} />;
}

function Answer(props: { run: Run; messages: AgentUIMessage[]; working: boolean; error?: string }) {
  const { run, messages, working, error } = props;
  const { documents, markdown, cited } = useMemo(() => {
    const parts = messages.filter((m) => m.role === "assistant").flatMap((m) => m.parts);
    const documents: AgentDocument[] =
      parts.find((p): p is Extract<typeof p, { type: "data-documents" }> => p.type === "data-documents")?.data ?? [];
    return { documents, ...renderWithCitations(parts, documents) };
  }, [messages]);

  return (
    <>
      {working && !markdown && (
        <p className="status">{documents.length ? `Reading ${documents.length} resources…` : "Searching…"}</p>
      )}

      {(markdown || error) && (
        <div className="report">
          {error && <p className="error">Something went wrong: {error}</p>}
          <Markdown>{markdown}</Markdown>

          {!working && run.mode === "summary" && documents.length > 0 && (
            <section className="sources">
              <h3>Resources</h3>
              <ol className="sources">
                {documents.map((d) => (
                  <li key={d.id} className={cited.has(d.index) ? "" : "uncited"}>
                    <span className="tabular-nums">[{d.index + 1}]</span>{" "}
                    <a href={d.url} target="_blank" rel="noreferrer">
                      {d.title}
                    </a>
                    {!cited.has(d.index) && " (read, not cited)"}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      )}

      <div className="foot">
        {!working && (
          <Link href="/" className="pill next">
            Start over
          </Link>
        )}
        <details className="profile">
          <summary>Your profile</summary>
          <pre>{describeProfile(run.profile)}</pre>
        </details>
      </div>
    </>
  );
}

/**
 * Anthropic splits cited text into separate parts, each carrying its own
 * citations. Join them back into one markdown string with a numbered link
 * after each cited span.
 */
function renderWithCitations(parts: AgentUIMessage["parts"], documents: AgentDocument[]) {
  const cited = new Set<number>();
  let markdown = "";
  for (const part of parts) {
    if (part.type !== "text") continue;
    markdown += part.text;
    const indexes = new Set<number>();
    for (const c of part.citations ?? []) {
      if (c.source.sourceType !== "document") continue;
      const index = Number(c.source.id);
      if (Number.isInteger(index) && documents[index]) indexes.add(index);
    }
    for (const index of [...indexes].sort((a, b) => a - b)) {
      cited.add(index);
      markdown += ` [[${index + 1}]](${documents[index].url} "${documents[index].title.replace(/"/g, "'")}")`;
    }
  }
  return { markdown, cited };
}
