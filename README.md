# VPP Resource Finder

A questionnaire that builds a user profile, then an agent searches an indexed
library of Virtual Power Plant resources and returns links or a cited summary.

## Architecture

- **Contentful** holds two content types: `question` (the questionnaire) and
  `resource` (links with metadata). Editors work entirely in Contentful.
- **Next.js on Vercel** serves the UI, the streaming agent route, the
  Contentful webhook, and a daily reconcile cron.
- **Postgres + pgvector** (Supabase) stores resources and their embedded
  chunks. Search is hybrid: vector similarity plus full-text, with the user's
  state applied as a soft score boost rather than a filter.
- **Voyage AI** for embeddings, **Claude** (Haiku for links, Sonnet for
  summaries) via the Vercel AI SDK.

Answering a request: finishing the questionnaire creates a `runs` row and
redirects to `/results/[id]`. On first visit the page streams the agent: search
picks the top resources for the profile, the app loads each one's full text,
and a single Claude call reads them all and writes the answer. The finished
answer is saved on the row, so reloading or sharing the URL shows it without
another model call. In summary mode the documents are sent with Anthropic's
native citations enabled, so every claim links back to the resource it came
from. See `src/lib/agent.ts` for the document and size limits.

Flow on publish: Contentful webhook → upsert metadata → fetch the URL (HTML or
PDF) → chunk → embed → store. The CMS description is always indexed as the
first chunk, so a resource stays searchable even if its URL can't be fetched.

## Setup

1. `cp .env.example .env.local` and fill it in.
2. Contentful: create a space, generate a delivery token and a management
   token, then run `pnpm contentful:setup` to create the content types.
3. Database: create a Supabase project, copy the session pooler connection
   string into `DATABASE_URL`, then run `pnpm db:migrate`.
4. Contentful webhook (Settings → Webhooks): URL
   `https://<your-app>/api/webhooks/contentful`, events Entry publish /
   unpublish / delete, custom header `x-webhook-secret` set to
   `CONTENTFUL_WEBHOOK_SECRET`.
5. `pnpm dev`

Publish some questions and resources. The first resources can be indexed with
`pnpm reindex` if the webhook isn't reachable yet (local dev).

## Questions

The app always asks for the user's state first (built in, not from
Contentful); that answer is matched against each resource's `state` field as a
score boost. Every Contentful question's answer is free text fed to the agent
and the search query as-is.

Leave `options` empty for a free-text question.

Each question is drawn as a list of tiles unless its `display` field says
otherwise:

- `interchange` uses the designer's role screen. The four loops and their
  labels are painted into `public/design/role.jpg`, so this only fits the role
  question as currently worded, with its four options in the order top left,
  top right, bottom left, bottom right. Changing those options means replacing
  the image.
- `signs` shows up to four options as numbered highway signs.

A list question can also set `signLabel` and `signNumber` to show a highway
sign beside the options.

## Search scoring

See `src/lib/search.ts`. Candidates come from the top vector matches, the top
vector matches among the user's own state's resources, and the top full-text
matches. Each candidate's score is a weighted sum of vector similarity, text
rank, and a state boost. A resource for the user's own state gets the full
boost. A resource with no state gets a smaller one, since federal and general
material applies in every state, unless it is tagged `international`:
resources about other countries have no state either but get no boost.
Otherwise resource tags are indexed as text in the first chunk, so they
influence search without special handling.

## Scripts

| Command                 | Purpose                                          |
| ----------------------- | ------------------------------------------------ |
| `pnpm contentful:setup` | Create or update content types (idempotent)      |
| `pnpm db:migrate`       | Apply `db/schema.sql`                            |
| `pnpm reindex`          | Sync and index everything not yet indexed        |
| `pnpm reindex --force`  | Reindex all resources                            |
| `pnpm contentful:import <file.json>` | Create draft resources from a JSON file (`--dry-run` to preview) |
| `pnpm test`             | Unit tests                                       |
| `pnpm typecheck`        | TypeScript                                       |

## Operations

- `GET /api/cron/reindex` with `Authorization: Bearer $CRON_SECRET` runs the
  reconcile. Vercel's cron calls it daily (`vercel.json`). Add `?force=1` to
  reindex everything.
- Resources have an `index_status` of `pending`, `indexed`, `partial` (URL
  fetch failed, description only) or `failed`, plus `index_error`.
- Rate limiting on `/api/agent` is enabled when the Upstash variables are set.
- Supabase free projects pause after a week without traffic. Either keep the
  cron on or move to Neon, which scales to zero instead of pausing.
