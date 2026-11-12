-- Run with: pnpm db:migrate
-- Embedding dimension must match EMBEDDING_DIMENSIONS in src/lib/embeddings.ts

create extension if not exists vector;

create table if not exists resources (
  id            text primary key,              -- Contentful entry id
  title         text not null,
  url           text not null,
  description   text,
  content       text,                         -- full extracted text of the URL, read by the agent
  state         text,                          -- null means not state specific (federal, general)
  tags          text[] not null default '{}',
  index_status  text not null default 'pending', -- pending | indexed | partial | failed
  index_error   text,
  content_hash  text,
  attempts      int not null default 0,
  updated_at    timestamptz not null default now(),
  indexed_at    timestamptz
);

create table if not exists resource_chunks (
  id           bigserial primary key,
  resource_id  text not null references resources(id) on delete cascade,
  chunk_index  int not null,
  content      text not null,
  embedding    vector(1024) not null,
  tsv          tsvector generated always as (to_tsvector('english', content)) stored
);

create index if not exists resource_chunks_resource_idx on resource_chunks (resource_id);
create index if not exists resource_chunks_embedding_idx on resource_chunks using hnsw (embedding vector_cosine_ops);
create index if not exists resource_chunks_tsv_idx on resource_chunks using gin (tsv);
create index if not exists resources_status_idx on resources (index_status);

-- One row per questionnaire submission. The answer is stored once the agent
-- finishes so /results/[id] can be reloaded or shared without another call.
create table if not exists runs (
  id          text primary key,
  profile     jsonb not null,
  mode        text not null,                  -- links | summary
  answer      jsonb,                          -- the assistant UIMessage, parts and citations included
  created_at  timestamptz not null default now()
);
