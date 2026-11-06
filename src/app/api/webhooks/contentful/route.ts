import { revalidateTag } from "next/cache";
import { after } from "next/server";
import { QUESTIONS_TAG, RESOURCES_TAG, fetchResource } from "@/lib/contentful";
import { removeResource, safeIndex, upsertResource } from "@/lib/indexer";

export const maxDuration = 300;

/**
 * Contentful webhook. Configure it for Entry publish, unpublish and delete
 * with a custom header `x-webhook-secret` matching CONTENTFUL_WEBHOOK_SECRET.
 * Indexing runs after the response is sent via `after()`.
 */
export async function POST(req: Request) {
  const secret = process.env.CONTENTFUL_WEBHOOK_SECRET;
  if (!secret || req.headers.get("x-webhook-secret") !== secret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const topic = req.headers.get("x-contentful-topic") ?? "";
  const payload = (await req.json()) as {
    sys?: { id?: string; contentType?: { sys?: { id?: string } } };
  };
  const entryId = payload.sys?.id;
  const contentType = payload.sys?.contentType?.sys?.id;
  if (!entryId || !contentType) {
    return Response.json({ error: "Missing sys.id or contentType" }, { status: 400 });
  }

  const action = topic.split(".").pop(); // publish | unpublish | delete | ...

  if (contentType === "question") {
    revalidateTag(QUESTIONS_TAG, "max");
    return Response.json({ ok: true, revalidated: QUESTIONS_TAG });
  }

  if (contentType === "resource") {
    revalidateTag(RESOURCES_TAG, "max");
    if (action === "unpublish" || action === "delete") {
      await removeResource(entryId);
      return Response.json({ ok: true, removed: entryId });
    }
    if (action === "publish") {
      // Fetch from the delivery API rather than trusting the payload shape,
      // which guarantees we index the published version.
      const resource = await fetchResource(entryId);
      if (!resource) return Response.json({ ok: false, error: "Not published" }, { status: 404 });
      await upsertResource(resource);
      after(() => safeIndex(entryId));
      return Response.json({ ok: true, queued: entryId });
    }
  }

  return Response.json({ ok: true, ignored: { contentType, action } });
}
