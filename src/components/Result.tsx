"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useEffect, useMemo } from "react";
import Markdown from "react-markdown";
import type { AgentDocument, AgentUIMessage, Mode } from "@/lib/agent";
import { describeProfile, type Profile } from "@/lib/profile";
import { PrimaryButton } from "./Questionnaire";

export function Result({
  profile,
  mode,
  onRestart,
}: {
  profile: Profile;
  mode: Mode;
  onRestart: () => void;
}) {
  const transport = useMemo(
    () => new DefaultChatTransport<AgentUIMessage>({ api: "/api/agent", body: { profile, mode } }),
    [profile, mode],
  );
  const { messages, sendMessage, setMessages, status, error } = useChat<AgentUIMessage>({ transport });

  // useChat aborts the in-flight request when this component unmounts, which
  // React Strict Mode does once on mount in dev. Clear the aborted attempt in
  // cleanup so the remount sends again instead of showing an empty result.
  useEffect(() => {
    void sendMessage({ text: "start" });
    return () => setMessages([]);
  }, [sendMessage, setMessages]);

  const { documents, markdown, cited } = useMemo(() => {
    const parts = messages.filter((m) => m.role === "assistant").flatMap((m) => m.parts);
    const documents: AgentDocument[] =
      parts.find((p): p is Extract<typeof p, { type: "data-documents" }> => p.type === "data-documents")?.data ?? [];
    return { documents, ...renderWithCitations(parts, documents) };
  }, [messages]);

  const working = status === "submitted" || status === "streaming";

  return (
    <div className="space-y-6">
      <details className="text-sm text-zinc-500">
        <summary className="cursor-pointer">Your profile</summary>
        <pre className="mt-2 whitespace-pre-wrap font-sans">{describeProfile(profile)}</pre>
      </details>

      {working && documents.length > 0 && !markdown && (
        <p className="text-sm text-zinc-500">Reading {documents.length} resources…</p>
      )}
      {working && documents.length === 0 && <p className="text-sm text-zinc-500">Searching…</p>}

      {error && (
        <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          Something went wrong: {error.message}
        </p>
      )}

      {markdown && (
        <div className="prose prose-zinc max-w-none dark:prose-invert">
          <Markdown>{markdown}</Markdown>
        </div>
      )}

      {!working && mode === "summary" && documents.length > 0 && (
        <section>
          <h3 className="text-sm font-medium uppercase tracking-wide text-zinc-500">Resources</h3>
          <ol className="mt-2 space-y-1 text-sm">
            {documents.map((d) => (
              <li key={d.id} className={cited.has(d.index) ? "" : "text-zinc-400"}>
                <span className="mr-2 tabular-nums">[{d.index + 1}]</span>
                <a href={d.url} target="_blank" rel="noreferrer" className="underline">
                  {d.title}
                </a>
                {!cited.has(d.index) && <span className="ml-2 text-xs">(read, not cited)</span>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {!working && <PrimaryButton onClick={onRestart}>Start over</PrimaryButton>}
    </div>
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
