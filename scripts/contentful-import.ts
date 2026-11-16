/**
 * Creates draft `resource` entries from a JSON file. Run with:
 *   pnpm contentful:import resources.json            # create drafts
 *   pnpm contentful:import resources.json --dry-run  # show what would happen
 *
 * The file is an array of { title, url, description?, state?, tags? }.
 * Entries are left unpublished for an editor to review; publishing is what
 * triggers indexing. Safe to re-run: the entry id is derived from the URL, and
 * a URL that any existing entry (draft or published) already uses is skipped.
 */
import "./load-env";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "contentful-management";
import { z } from "zod";
import { US_STATES } from "../src/lib/states";

const stateCodes = new Set(US_STATES.map((s) => s.code));

const resourceSchema = z.object({
  title: z.string().trim().min(1).max(255),
  url: z.string().trim().regex(/^https?:\/\/.+/).max(255),
  description: z.string().trim().min(1).nullish(),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .refine((s) => stateCodes.has(s), "must be a two-letter U.S. state code")
    .nullish(),
  tags: z.array(z.string().trim().min(1).max(255)).default([]),
});

/** Two spellings of one page should not become two entries. */
function urlKey(url: string): string {
  return url.trim().replace(/^http:/i, "https:").replace(/\/+$/, "").toLowerCase();
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const file = args.find((a) => !a.startsWith("--"));
  if (!file) throw new Error("Usage: pnpm contentful:import <file.json> [--dry-run]");

  const resources = z.array(resourceSchema).parse(JSON.parse(readFileSync(file, "utf8")));

  const client = createClient(
    { accessToken: need("CONTENTFUL_MANAGEMENT_TOKEN") },
    {
      type: "plain",
      defaults: {
        spaceId: need("CONTENTFUL_SPACE_ID"),
        environmentId: process.env.CONTENTFUL_ENVIRONMENT ?? "master",
      },
    },
  );

  const locales = await client.locale.getMany({});
  const locale = locales.items.find((l) => l.default)?.code;
  if (!locale) throw new Error("No default locale in this environment");

  const taken = new Map<string, string>();
  for (let skip = 0; ; ) {
    const page = await client.entry.getMany({ query: { content_type: "resource", limit: 200, skip } });
    for (const e of page.items) {
      const url = (e.fields.url as Record<string, string> | undefined)?.[locale];
      if (url) taken.set(urlKey(url), e.sys.id);
    }
    skip += page.items.length;
    if (skip >= page.total || page.items.length === 0) break;
  }

  let created = 0;
  for (const r of resources) {
    const key = urlKey(r.url);
    const existing = taken.get(key);
    if (existing) {
      console.log(`skip    ${r.url} (already entry ${existing})`);
      continue;
    }
    const entryId = `resource-${createHash("sha256").update(key).digest("hex").slice(0, 16)}`;
    const values = { title: r.title, url: r.url, description: r.description, state: r.state, tags: r.tags };
    const fields = Object.fromEntries(
      Object.entries(values)
        .filter(([, v]) => v != null && !(Array.isArray(v) && v.length === 0))
        .map(([k, v]) => [k, { [locale]: v }]),
    );
    if (!dryRun) await client.entry.createWithId({ contentTypeId: "resource", entryId }, { fields });
    taken.set(key, entryId);
    created++;
    console.log(`${dryRun ? "would create" : "created"} ${entryId}  ${r.title}`);
  }

  const skipped = resources.length - created;
  console.log(`${created} draft${created === 1 ? "" : "s"} ${dryRun ? "would be created" : "created"}, ${skipped} skipped`);
}

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name} in .env.local`);
  return v;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
