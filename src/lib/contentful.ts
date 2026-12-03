import { createClient, type EntrySkeletonType, type EntryFieldTypes } from "contentful";
import { cacheLife, cacheTag } from "next/cache";
import { requireEnv } from "./env";

export const QUESTIONS_TAG = "questions";
export const RESOURCES_TAG = "resources";

/**
 * How a question is drawn. `interchange` uses the role scene, whose four loops
 * and their labels are painted into the image, so it only suits the role
 * question as currently worded. `signs` shows up to four options as highway
 * signs. Anything else falls back to `list`.
 */
export const QUESTION_DISPLAYS = ["list", "interchange", "signs"] as const;
export type QuestionDisplay = (typeof QUESTION_DISPLAYS)[number];

export type QuestionSkeleton = EntrySkeletonType<
  {
    text: EntryFieldTypes.Symbol;
    helpText?: EntryFieldTypes.Text;
    options?: EntryFieldTypes.Array<EntryFieldTypes.Symbol>;
    allowMultiple?: EntryFieldTypes.Boolean;
    display?: EntryFieldTypes.Symbol<QuestionDisplay>;
    signLabel?: EntryFieldTypes.Symbol;
    signNumber?: EntryFieldTypes.Integer;
  },
  "question"
>;

export type ResourceSkeleton = EntrySkeletonType<
  {
    title: EntryFieldTypes.Symbol;
    url: EntryFieldTypes.Symbol;
    description?: EntryFieldTypes.Text;
    state?: EntryFieldTypes.Symbol;
    tags?: EntryFieldTypes.Array<EntryFieldTypes.Symbol>;
  },
  "resource"
>;

export type Question = {
  id: string;
  text: string;
  helpText: string | null;
  options: string[];
  allowMultiple: boolean;
  display: QuestionDisplay;
  /** Text and number for the highway sign beside a `list` question. No label, no sign. */
  signLabel: string | null;
  signNumber: number | null;
};

export type Resource = {
  id: string;
  title: string;
  url: string;
  description: string | null;
  state: string | null;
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
    order: ["sys.createdAt"],
    limit: 200,
  });
  return entries.items.map((e) => ({
    id: e.sys.id,
    text: e.fields.text,
    helpText: e.fields.helpText ?? null,
    options: e.fields.options ?? [],
    allowMultiple: e.fields.allowMultiple ?? false,
    display: e.fields.display ?? "list",
    signLabel: e.fields.signLabel ?? null,
    signNumber: e.fields.signNumber ?? null,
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
    tags?: string[];
  };
  return {
    id: e.sys.id,
    title: f.title,
    url: f.url,
    description: f.description ?? null,
    state: f.state?.trim() || null,
    tags: f.tags ?? [],
  };
}
