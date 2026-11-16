import { createHash } from "node:crypto";
import { sql } from "./db";
import { chunkText } from "./chunk";
import { embed, toVectorLiteral } from "./embeddings";
import { extractFromUrl } from "./extract";
import { fetchAllResources, type Resource } from "./contentful";

export type IndexStatus = "pending" | "indexed" | "partial" | "failed";

/** Writes CMS metadata to the resources table and marks it for (re)indexing. */
export async function upsertResource(r: Resource): Promise<void> {
  await sql`
    insert into resources (id, title, url, description, state, tags, index_status, updated_at)
    values (${r.id}, ${r.title}, ${r.url}, ${r.description}, ${r.state},
            ${r.tags}::text[], 'pending', now())
    on conflict (id) do update set
      title = excluded.title,
      url = excluded.url,
      description = excluded.description,
      state = excluded.state,
      tags = excluded.tags,
      index_status = 'pending',
      attempts = 0,
      updated_at = now()
  `;
}

export async function removeResource(id: string): Promise<void> {
  await sql`delete from resources where id = ${id}`;
}

/**
 * Fetches the resource's URL, stores the full text for the agent to read,
 * then chunks and embeds it for search. The CMS description is always
 * indexed as chunk 0 so a resource stays searchable even when its URL cannot
 * be fetched.
 */
export async function indexResource(id: string): Promise<IndexStatus> {
  const [row] = await sql<
    Array<{
      title: string;
      url: string;
      description: string | null;
      tags: string[];
      content_hash: string | null;
    }>
  >`select title, url, description, tags, content_hash from resources where id = ${id}`;
  if (!row) throw new Error(`Resource ${id} not found`);

  let fetchError: string | null = null;
  let body = "";
  try {
    const extracted = await extractFromUrl(row.url);
    body = extracted.text;
  } catch (err) {
    fetchError = describeError(err);
  }

  // Metadata goes into the first chunk's text so it contributes to search
  // naturally instead of through special-case boosts.
  const topics = row.tags.length ? `Topics: ${row.tags.join(", ")}` : "";
  const header = [row.title, row.description ?? "", topics].filter(Boolean).join("\n\n");
  const chunks = [header, ...chunkText(body).map((c) => `${row.title}\n\n${c}`)];
  const hash = createHash("sha256").update(chunks.join("\u0000")).digest("hex");

  const status: IndexStatus = fetchError ? "partial" : "indexed";

  if (hash === row.content_hash) {
    await sql`
      update resources set index_status = ${status}, index_error = ${fetchError},
        indexed_at = now(), attempts = attempts + 1 where id = ${id}
    `;
    return status;
  }

  const vectors = await embed(chunks, "document");

  await sql.begin(async (tx) => {
    await tx`update resources set content = ${body || null} where id = ${id}`;
    await tx`delete from resource_chunks where resource_id = ${id}`;
    for (let i = 0; i < chunks.length; i++) {
      await tx`
        insert into resource_chunks (resource_id, chunk_index, content, embedding)
        values (${id}, ${i}, ${chunks[i]}, ${toVectorLiteral(vectors[i])}::vector)
      `;
    }
    await tx`
      update resources set index_status = ${status}, index_error = ${fetchError},
        content_hash = ${hash}, indexed_at = now(), attempts = attempts + 1
      where id = ${id}
    `;
  });
  return status;
}

export async function markFailed(id: string, err: unknown): Promise<void> {
  const message = err instanceof Error ? err.message : String(err);
  await sql`
    update resources set index_status = 'failed', index_error = ${message},
      attempts = attempts + 1 where id = ${id}
  `;
}

/** Index one resource, recording failure instead of throwing. */
export async function safeIndex(id: string): Promise<IndexStatus> {
  try {
    return await indexResource(id);
  } catch (err) {
    console.error(`[indexer] ${id} failed`, err);
    await markFailed(id, err);
    return "failed";
  }
}

const MAX_ATTEMPTS = 5;

/**
 * Reconciles the database with Contentful: upserts every published resource,
 * removes rows that were unpublished, then indexes whatever is not yet
 * indexed. With force=true everything is reindexed.
 */
export async function syncAll(opts: { force?: boolean } = {}): Promise<{
  total: number;
  indexed: number;
  partial: number;
  failed: number;
  removed: number;
}> {
  const resources = await fetchAllResources();
  const ids = resources.map((r) => r.id);

  const removedRows = await sql<Array<{ id: string }>>`
    delete from resources where id <> all(${ids}::text[]) returning id
  `;

  for (const r of resources) {
    const [existing] = await sql<Array<{ index_status: IndexStatus; updated_at: Date }>>`
      select index_status from resources where id = ${r.id}
    `;
    const metadataChanged = await hasMetadataChanged(r);
    if (!existing || metadataChanged || opts.force) await upsertResource(r);
  }

  const pending = await sql<Array<{ id: string }>>`
    select id from resources
    where ${opts.force ?? false} or (index_status <> 'indexed' and attempts < ${MAX_ATTEMPTS})
  `;

  const counts = { total: resources.length, indexed: 0, partial: 0, failed: 0, removed: removedRows.length };
  for (const { id } of pending) {
    const status = await safeIndex(id);
    if (status === "indexed") counts.indexed++;
    else if (status === "partial") counts.partial++;
    else counts.failed++;
  }
  return counts;
}

async function hasMetadataChanged(r: Resource): Promise<boolean> {
  const [row] = await sql<Array<{ same: boolean }>>`
    select (title = ${r.title} and url = ${r.url}
      and description is not distinct from ${r.description}
      and state is not distinct from ${r.state}
      and tags = ${r.tags}::text[]) as same
    from resources where id = ${r.id}
  `;
  return row ? !row.same : true;
}

/** undici hides the useful part (ENOTFOUND, ECONNRESET, CERT_...) in `cause`. */
function describeError(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause = err.cause as { code?: string; message?: string } | undefined;
  const detail = cause?.code ?? cause?.message;
  return detail ? `${err.message} (${detail})` : err.message;
}
