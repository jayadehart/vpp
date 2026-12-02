import { sql } from "./db";
import { embedQuery, toVectorLiteral } from "./embeddings";
import type { Profile } from "./profile";
import { INTERNATIONAL_TAG } from "./states";

export type SearchHit = {
  id: string;
  title: string;
  url: string;
  description: string | null;
  state: string | null;
  tags: string[];
  score: number;
  snippets: string[];
};

const CANDIDATES = 60;

// Soft scoring weights. State boosts rather than filters. A resource for the
// user's own state gets the full boost. A federal or general one (state null)
// applies everywhere in the U.S., so it gets a smaller boost: enough to beat
// another state's resource, not enough to crowd out the user's own state. A
// resource tagged international also has no state but applies to none, so it
// gets no boost.
const W = {
  vector: 0.6,
  text: 0.2,
  stateMatch: 0.15,
  national: 0.1,
};

/**
 * Hybrid search over resource chunks: pgvector cosine similarity plus
 * Postgres full-text rank, candidates unioned, then profile boosts applied.
 * Results are aggregated per resource with the best-scoring snippets.
 */
export async function searchResources(
  query: string,
  profile: Profile,
  limit = 8,
): Promise<SearchHit[]> {
  const vector = toVectorLiteral(await embedQuery(query));
  const state = profile.state;

  const rows = await sql<Array<SearchHit & { score: string | number }>>`
    with q as (
      select ${vector}::vector as v, websearch_to_tsquery('english', ${query}) as tsq
    ),
    nearest as (
      select c.id, c.resource_id, c.content, 1 - (c.embedding <=> q.v) as vec_score
      from resource_chunks c, q
      order by c.embedding <=> q.v
      limit ${CANDIDATES}
    ),
    -- Long national reports have hundreds of chunks and can fill every
    -- candidate slot, so the user's own state's resources are always
    -- considered alongside the nearest chunks overall.
    own_state as (
      select c.id, c.resource_id, c.content, 1 - (c.embedding <=> q.v) as vec_score
      from resource_chunks c
      join resources r on r.id = c.resource_id, q
      where lower(r.state) = lower(${state}::text)
      order by c.embedding <=> q.v
      limit ${CANDIDATES}
    ),
    vec as (
      select * from nearest
      union
      select * from own_state
    ),
    txt as (
      select c.id, c.resource_id, c.content, ts_rank_cd(c.tsv, q.tsq, 32) as text_score
      from resource_chunks c, q
      where c.tsv @@ q.tsq
      order by text_score desc
      limit ${CANDIDATES}
    ),
    cand as (
      select coalesce(v.id, t.id) as id,
             coalesce(v.resource_id, t.resource_id) as resource_id,
             coalesce(v.content, t.content) as content,
             coalesce(v.vec_score, 0) as vec_score,
             coalesce(t.text_score, 0) as text_score
      from vec v full outer join txt t on v.id = t.id
    ),
    scored as (
      select c.resource_id, c.content,
        c.vec_score * ${W.vector}::float8
        + c.text_score * ${W.text}::float8
        + case
            when ${state}::text is null then 0.0
            when lower(r.state) = lower(${state}::text) then ${W.stateMatch}::float8
            when r.state is null and not exists (
              select 1 from unnest(r.tags) as tag where lower(tag) = ${INTERNATIONAL_TAG}
            ) then ${W.national}::float8
            else 0.0
          end as score
      from cand c
      join resources r on r.id = c.resource_id
    )
    select r.id, r.title, r.url, r.description, r.state, r.tags,
           max(s.score) as score,
           (array_agg(s.content order by s.score desc))[1:3] as snippets
    from scored s
    join resources r on r.id = s.resource_id
    group by r.id, r.title, r.url, r.description, r.state, r.tags
    order by score desc
    limit ${limit}
  `;

  return rows.map((r) => ({ ...r, score: Number(r.score) }));
}

export type ResourceDocument = {
  id: string;
  title: string;
  url: string;
  description: string | null;
  content: string | null;
};

/** Full text of resources, in the order of the ids given. */
export async function getResourceDocuments(ids: string[]): Promise<ResourceDocument[]> {
  if (!ids.length) return [];
  const rows = await sql<ResourceDocument[]>`
    select id, title, url, description, content from resources where id = any(${ids}::text[])
  `;
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => byId.get(id)).filter((r): r is ResourceDocument => Boolean(r));
}
