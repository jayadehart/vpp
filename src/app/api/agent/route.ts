import { createUIMessageStream, createUIMessageStreamResponse, toUIMessageStream } from "ai";
import { z } from "zod";
import { findResources, runAgent, type AgentUIMessage } from "@/lib/agent";
import { checkRateLimit } from "@/lib/ratelimit";
import { getRun, saveAnswer } from "@/lib/runs";

export const maxDuration = 120;

const bodySchema = z.object({ runId: z.string() });

export async function POST(req: Request) {
  if (!(await checkRateLimit(req))) {
    return Response.json({ error: "Too many requests" }, { status: 429 });
  }

  // useChat also sends `messages`; the prompt is built server side so they are ignored.
  const parsed = bodySchema.safeParse(await req.json());
  if (!parsed.success) {
    return Response.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const run = await getRun(parsed.data.runId);
  if (!run) return Response.json({ error: "Unknown run" }, { status: 404 });
  if (run.answer) return Response.json({ error: "Run already answered" }, { status: 409 });
  const { profile, mode } = run;

  const stream = createUIMessageStream<AgentUIMessage>({
    execute: async ({ writer }) => {
      const hits = await findResources(profile);
      const { result, documents } = await runAgent({ profile, mode, hits, abortSignal: req.signal });
      writer.write({ type: "data-documents", data: documents });
      writer.merge(toUIMessageStream({ stream: result.stream }));
    },
    // Only a complete answer is kept. A client that disconnects mid-stream
    // aborts the model call, and the run stays open for the next visit.
    onEnd: async ({ responseMessage, isAborted }) => {
      const complete = !isAborted && !req.signal.aborted && responseMessage.parts.some((p) => p.type === "text");
      if (complete) await saveAnswer(run.id, responseMessage);
    },
    onError: (err) => (err instanceof Error ? err.message : "Something went wrong"),
  });

  return createUIMessageStreamResponse({ stream });
}
