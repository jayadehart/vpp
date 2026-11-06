/**
 * Creates (or updates) the `question` and `resource` content types in your
 * Contentful space. Idempotent. Run with: pnpm contentful:setup
 */
import "./load-env";
import { createClient } from "contentful-management";
import type { ContentTypeProps, EditorInterfaceProps } from "contentful-management";

type Fields = ContentTypeProps["fields"];

const questionFields: Fields = [
  { id: "text", name: "Question", type: "Symbol", required: true, localized: false },
  { id: "helpText", name: "Help text", type: "Text", required: false, localized: false },
  { id: "order", name: "Order", type: "Integer", required: true, localized: false },
  {
    id: "options",
    name: "Options (leave empty for free text)",
    type: "Array",
    required: false,
    localized: false,
    items: { type: "Symbol", validations: [] },
  },
  { id: "allowMultiple", name: "Allow multiple answers", type: "Boolean", required: false, localized: false },
];

const resourceFields: Fields = [
  { id: "title", name: "Title", type: "Symbol", required: true, localized: false },
  {
    id: "url",
    name: "URL",
    type: "Symbol",
    required: true,
    localized: false,
    validations: [{ regexp: { pattern: "^https?://.+", flags: "" } }],
  },
  { id: "description", name: "Description", type: "Text", required: false, localized: false },
  { id: "state", name: "State (blank = federal / general)", type: "Symbol", required: false, localized: false },
  {
    id: "audience",
    name: "Audience",
    type: "Array",
    required: false,
    localized: false,
    items: { type: "Symbol", validations: [] },
  },
  { id: "tags", name: "Tags", type: "Array", required: false, localized: false, items: { type: "Symbol", validations: [] } },
];

const contentTypes: Array<{ id: string; name: string; displayField: string; fields: Fields }> = [
  { id: "question", name: "Question", displayField: "text", fields: questionFields },
  { id: "resource", name: "Resource", displayField: "title", fields: resourceFields },
];

async function main() {
  const spaceId = need("CONTENTFUL_SPACE_ID");
  const token = need("CONTENTFUL_MANAGEMENT_TOKEN");
  const environmentId = process.env.CONTENTFUL_ENVIRONMENT ?? "master";

  const client = createClient(
    { accessToken: token },
    { type: "plain", defaults: { spaceId, environmentId } },
  );

  for (const ct of contentTypes) {
    const params = { contentTypeId: ct.id };
    const existing = await client.contentType.get(params).catch(() => null);
    const saved = existing
      ? await client.contentType.update(params, {
          ...existing,
          name: ct.name,
          displayField: ct.displayField,
          fields: ct.fields,
        })
      : await client.contentType.createWithId(params, {
          name: ct.name,
          displayField: ct.displayField,
          fields: ct.fields,
        });
    await client.contentType.publish(params, saved);
    console.log(`${existing ? "updated" : "created"} + published content type "${ct.id}"`);
  }

  // Editor hints so non-technical editors see what each field is for.
  const editorControls: Record<string, EditorInterfaceProps["controls"]> = {
    question: [
      { fieldId: "text", widgetId: "singleLine" },
      { fieldId: "helpText", widgetId: "multipleLine" },
      { fieldId: "order", widgetId: "numberEditor", settings: { helpText: "Questions are shown in ascending order." } },
      { fieldId: "options", widgetId: "tagEditor", settings: { helpText: "Answer choices. Leave empty to show a free-text box." } },
      { fieldId: "allowMultiple", widgetId: "boolean" },
    ],
    resource: [
      { fieldId: "title", widgetId: "singleLine" },
      { fieldId: "url", widgetId: "urlEditor", settings: { helpText: "Web page or PDF. Content is fetched and indexed on publish." } },
      { fieldId: "description", widgetId: "multipleLine", settings: { helpText: "What this resource covers. Used for search, so be specific." } },
      { fieldId: "state", widgetId: "singleLine", settings: { helpText: "Two-letter state code (VA). Leave blank for federal or general resources." } },
      { fieldId: "audience", widgetId: "tagEditor", settings: { helpText: "Who this is for, e.g. homeowner, regulator, utility." } },
      { fieldId: "tags", widgetId: "tagEditor", settings: { helpText: "Topics, e.g. policy guidance, infographic, incentives." } },
    ],
  };

  for (const [contentTypeId, controls] of Object.entries(editorControls)) {
    const ui = await client.editorInterface.get({ contentTypeId });
    await client.editorInterface.update({ contentTypeId }, { ...ui, controls });
    console.log(`updated editor interface for "${contentTypeId}"`);
  }

  console.log("done");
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
