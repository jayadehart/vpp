import { createUIMessageStream, createUIMessageStreamResponse, toUIMessageStream } from "ai";
import { z } from "zod";
import { findResources, runAgent, type AgentUIMessage } from "@/lib/agent";
import { profileSchema } from "@/lib/profile";
import { checkRateLimit } from "@/lib/ratelimit";

export const maxDuration = 120;

const bodySchema = z.object({
  profile: profileSchema,
  mode: z.enum(["links", "summary"]).default("summary"),
});

export async function POST(req: Request) {
  if (!(await checkRateLimit(req))) {
    return Response.json({ error: "Too many requests" }, { status: 429 });
  }

  // useChat also sends `messages`; the prompt is built server side so they are ignored.
  const parsed = bodySchema.safeParse(await req.json());
  if (!parsed.success) {
    return Response.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { profile, mode } = parsed.data;

  const stream = createUIMessageStream<AgentUIMessage>({
    execute: async ({ writer }) => {
      const hits = await findResources(profile);
      const { result, documents } = await runAgent({ profile, mode, hits });
      writer.write({ type: "data-documents", data: documents });
      writer.merge(toUIMessageStream({ stream: result.stream }));
    },
    onError: (err) => (err instanceof Error ? err.message : "Something went wrong"),
  });

  return createUIMessageStreamResponse({ stream });
}
