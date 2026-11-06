import { syncAll } from "@/lib/indexer";

export const maxDuration = 300;

/**
 * Daily reconcile. Vercel cron sends `Authorization: Bearer $CRON_SECRET`.
 * Call manually with the same header and `?force=1` to reindex everything.
 */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization");
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const force = new URL(req.url).searchParams.get("force") === "1";
  const result = await syncAll({ force });
  return Response.json(result);
}
