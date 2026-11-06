import { createClient, type EntrySkeletonType, type EntryFieldTypes } from "contentful";
import { cacheLife, cacheTag } from "next/cache";
import { requireEnv } from "./env";

export const QUESTIONS_TAG = "questions";
export const RESOURCES_TAG = "resources";

export type QuestionSkeleton = EntrySkeletonType<
  {
    text: EntryFieldTypes.Symbol;
    helpText?: EntryFieldTypes.Text;
    order: EntryFieldTypes.Integer;
    options?: EntryFieldTypes.Array<EntryFieldTypes.Symbol>;
    allowMultiple?: EntryFieldTypes.Boolean;
  },
  "question"
>;

export type ResourceSkeleton = EntrySkeletonType<
  {
    title: EntryFieldTypes.Symbol;
    url: EntryFieldTypes.Symbol;
    description?: EntryFieldTypes.Text;
    state?: EntryFieldTypes.Symbol;
    audience?: EntryFieldTypes.Array<EntryFieldTypes.Symbol>;
    tags?: EntryFieldTypes.Array<EntryFieldTypes.Symbol>;
  },
  "resource"
>;

export type Question = {
  id: string;
  text: string;
  helpText: string | null;
  order: number;
  options: string[];
  allowMultiple: boolean;
};

export type Resource = {
  id: string;
  title: string;
  url: string;
  description: string | null;
  state: string | null;
  audience: string[];
  tags: string[];
};

function client() {
  return createClient({
    space: requireEnv("CONTENTFUL_SPACE_ID"),
    environment: process.env.CONTENTFUL_ENVIRONMENT ?? "master",
    accessToken: requireEnv("CONTENTFUL_DELIVERY_TOKEN"),
  }).withoutUnresolvableLinks;
}

export async function getQuestions(): Promise<Question[]> {
  "use cache";
  cacheTag(QUESTIONS_TAG);
  cacheLife("days");

  if (!process.env.CONTENTFUL_SPACE_ID || !process.env.CONTENTFUL_DELIVERY_TOKEN) {
    console.warn("[contentful] CONTENTFUL_SPACE_ID / CONTENTFUL_DELIVERY_TOKEN not set; no questions loaded");
    return [];
  }

  const entries = await client().getEntries<QuestionSkeleton>({
    content_type: "question",
    order: ["fields.order"],
    limit: 200,
  });
  return entries.items.map((e) => ({
    id: e.sys.id,
    text: e.fields.text,
    helpText: e.fields.helpText ?? null,
    order: e.fields.order,
    options: e.fields.options ?? [],
    allowMultiple: e.fields.allowMultiple ?? false,
  }));
}

/** Uncached: used by the indexer, which needs the current published state. */
export async function fetchAllResources(): Promise<Resource[]> {
  const out: Resource[] = [];
  let skip = 0;
  const limit = 200;
  for (;;) {
    const page = await client().getEntries<ResourceSkeleton>({
      content_type: "resource",
      limit,
      skip,
    });
    out.push(...page.items.map(toResource));
    skip += page.items.length;
    if (skip >= page.total || page.items.length === 0) break;
  }
  return out;
}

export async function fetchResource(id: string): Promise<Resource | null> {
  try {
    const entry = await client().getEntry<ResourceSkeleton>(id);
    return entry.sys.contentType.sys.id === "resource" ? toResource(entry) : null;
  } catch {
    return null;
  }
}

function toResource(e: {
  sys: { id: string };
  fields: ResourceSkeleton["fields"] extends infer F ? { [K in keyof F]: unknown } : never;
}): Resource {
  const f = e.fields as {
    title: string;
    url: string;
    description?: string;
    state?: string;
    audience?: string[];
    tags?: string[];
  };
  return {
    id: e.sys.id,
    title: f.title,
    url: f.url,
    description: f.description ?? null,
    state: f.state?.trim() || null,
    audience: f.audience ?? [],
    tags: f.tags ?? [],
  };
}
