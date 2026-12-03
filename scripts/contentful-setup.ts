/**
 * Creates (or updates) the `question` and `resource` content types in your
 * Contentful space. Idempotent. Run with: pnpm contentful:setup
 */
import "./load-env";
import { createClient } from "contentful-management";
import type { ContentTypeProps, EditorInterfaceProps } from "contentful-management";
import { QUESTION_DISPLAYS } from "../src/lib/contentful";
import { INTERNATIONAL_TAG } from "../src/lib/states";

type Fields = ContentTypeProps["fields"];

const questionFields: Fields = [
  { id: "text", name: "Question", type: "Symbol", required: true, localized: false },
  { id: "helpText", name: "Help text", type: "Text", required: false, localized: false },
  {
    id: "options",
    name: "Options (leave empty for free text)",
    type: "Array",
    required: false,
    localized: false,
    items: { type: "Symbol", validations: [] },
  },
  { id: "allowMultiple", name: "Allow multiple answers", type: "Boolean", required: false, localized: false },
  {
    id: "display",
    name: "Screen layout",
    type: "Symbol",
    required: false,
    localized: false,
    validations: [{ in: [...QUESTION_DISPLAYS] }],
  },
  { id: "signLabel", name: "Road sign label", type: "Symbol", required: false, localized: false },
  { id: "signNumber", name: "Road sign number", type: "Integer", required: false, localized: false },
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
    let existing = await client.contentType.get(params).catch(() => null);

    // Contentful refuses to delete a field outright: it must be published as
    // omitted first, then removed in a second publish.
    const wanted = new Set(ct.fields.map((f) => f.id));
    const removed = existing?.fields.filter((f) => !wanted.has(f.id)) ?? [];
    if (existing && removed.length) {
      const omitted = await client.contentType.update(params, {
        ...existing,
        fields: existing.fields.map((f) => (wanted.has(f.id) ? f : { ...f, omitted: true })),
      });
      existing = await client.contentType.publish(params, omitted);
      console.log(`omitted fields on "${ct.id}": ${removed.map((f) => f.id).join(", ")}`);
    }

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
      { fieldId: "options", widgetId: "tagEditor", settings: { helpText: "Answer choices. Leave empty to show a free-text box." } },
      { fieldId: "allowMultiple", widgetId: "boolean" },
      { fieldId: "display", widgetId: "dropdown", settings: { helpText: "Leave empty for the standard list. \"interchange\" is the role screen and needs exactly four options, in the order top left, top right, bottom left, bottom right. \"signs\" shows up to four options as highway signs." } },
      { fieldId: "signLabel", widgetId: "singleLine", settings: { helpText: "Standard list only: text for the highway sign beside the options. Leave empty for no sign." } },
      { fieldId: "signNumber", widgetId: "numberEditor", settings: { helpText: "Number shown in the arrow under the sign." } },
    ],
    resource: [
      { fieldId: "title", widgetId: "singleLine" },
      { fieldId: "url", widgetId: "urlEditor", settings: { helpText: "Web page or PDF. Content is fetched and indexed on publish." } },
      { fieldId: "description", widgetId: "multipleLine", settings: { helpText: "What this resource covers. Used for search, so be specific." } },
      { fieldId: "state", widgetId: "singleLine", settings: { helpText: "Two-letter state code (VA). Leave blank for federal or general resources." } },
      { fieldId: "tags", widgetId: "tagEditor", settings: { helpText: `Topics and audience, e.g. policy guidance, incentives, homeowner, regulator. Add "${INTERNATIONAL_TAG}" to resources about other countries so they are not treated as applying to every U.S. state.` } },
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
