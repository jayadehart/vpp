import { anthropic } from "@ai-sdk/anthropic";
import { streamText, type UIMessage, type UserModelMessage } from "ai";
import { describeProfile, type Mode, type Profile } from "./profile";
import { getResourceDocuments, searchResources, type SearchHit } from "./search";

export type { Mode };

const MODELS: Record<Mode, string> = {
  links: "claude-haiku-5-5",
  summary: "claude-sonnet-5-5",
};

/** How many resources the agent reads in full, and how much of each. */
const MAX_DOCUMENTS = 5;
const MAX_CHARS_PER_DOCUMENT = 60_000;
const HITS_PER_QUERY = 6;

export type AgentDocument = {
  /** Position in the prompt; citations refer to this index. */
  index: number;
  id: string;
  title: string;
  url: string;
};

/** Data parts the agent route streams to the client alongside the model text. */
export type AgentUIMessage = UIMessage<unknown, { documents: AgentDocument[] }>;

/**
 * Search is only used to pick which resources to read. One query is built
 * from the whole profile and one from each individual answer; hits are
 * merged by best score.
 */
export async function findResources(profile: Profile): Promise<SearchHit[]> {
  const queries = [...new Set([describeProfile(profile), ...profile.answers.map((a) => a.answer)])];
  const best = new Map<string, SearchHit>();
  for (const query of queries) {
    for (const hit of await searchResources(query, profile, HITS_PER_QUERY)) {
      const prev = best.get(hit.id);
      if (!prev || hit.score > prev.score) best.set(hit.id, hit);
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, MAX_DOCUMENTS);
}

function instructions(profile: Profile, mode: Mode): string {
  const output =
    mode === "links"
      ? `Reply with a markdown list of the 3 to 5 resources that best fit this user, most relevant first. Each item is the resource title as a markdown link to its URL, then one sentence on why it fits. No introduction, no summary.`
      : `Write a concise synopsis, 2 to 4 short paragraphs, of what these resources say that is relevant to this user, for a non-expert. Ground every claim in the documents; citations are attached automatically, so do not write a bibliography or paste URLs. If a document is not relevant, leave it out.`;

  return `You help people find and understand resources about Virtual Power Plants (VPPs): policy guidance, program documents, infographics, reports.

User profile from the questionnaire:
${describeProfile(profile)}

The documents attached are the resources our search found for this user. Read them in full. Only refer to these documents; never invent resources or URLs. If none are relevant, say so plainly.

${output}`;
}

export async function runAgent(opts: { profile: Profile; mode: Mode; hits: SearchHit[]; abortSignal?: AbortSignal }) {
  const { profile, mode, hits, abortSignal } = opts;
  const docs = await getResourceDocuments(hits.map((h) => h.id));

  const documents: AgentDocument[] = docs.map((d, index) => ({ index, id: d.id, title: d.title, url: d.url }));

  const user: UserModelMessage = {
    role: "user",
    content: [
      ...docs.map((d) => ({
        type: "file" as const,
        mediaType: "text/plain",
        filename: d.title,
        data: {
          type: "text" as const,
          text: [d.description ?? "", d.content ?? ""].filter(Boolean).join("\n\n").slice(0, MAX_CHARS_PER_DOCUMENT) || d.title,
        },
        providerOptions: {
          anthropic: {
            title: d.title,
            context: `Source URL: ${d.url}`,
            citations: { enabled: mode === "summary" },
          },
        },
      })),
      { type: "text" as const, text: instructions(profile, mode) },
    ],
  };

  const result = streamText({
    model: anthropic(MODELS[mode]),
    messages: [user],
    abortSignal,
  });

  return { result, documents };
}
