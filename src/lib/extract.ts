import * as cheerio from "cheerio";
import { extractText, getDocumentProxy } from "unpdf";

const FETCH_TIMEOUT_MS = 30_000;
const MAX_BYTES = 25 * 1024 * 1024;
const MAX_CHARS = 300_000;

export type Extracted = { text: string; title: string | null; kind: "html" | "pdf" };

export async function extractFromUrl(url: string): Promise<Extracted> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; vpp-resource-indexer/1.0)",
      Accept: "text/html,application/pdf;q=0.9,*/*;q=0.8",
    },
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`Fetch failed: ${res.status} ${res.statusText}`);

  const contentType = res.headers.get("content-type") ?? "";
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.byteLength > MAX_BYTES) throw new Error(`Document too large: ${buf.byteLength} bytes`);

  const isPdf =
    contentType.includes("application/pdf") ||
    url.toLowerCase().endsWith(".pdf") ||
    buf.subarray(0, 5).toString("latin1") === "%PDF-";

  const extracted = isPdf ? await fromPdf(buf) : fromHtml(buf.toString("utf8"));
  return { ...extracted, text: extracted.text.slice(0, MAX_CHARS) };
}

async function fromPdf(buf: Buffer): Promise<Extracted> {
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const { text } = await extractText(pdf, { mergePages: true });
  const meta = await pdf.getMetadata().catch(() => null);
  const info = meta?.info as { Title?: string } | undefined;
  return { text: normalize(text), title: info?.Title?.trim() || null, kind: "pdf" };
}

function fromHtml(html: string): Extracted {
  const $ = cheerio.load(html);
  $("script, style, noscript, iframe, svg, nav, header, footer, aside").remove();
  // Forms are usually search boxes and sign-ups, but ASP.NET WebForms sites
  // wrap the entire page in one, so only drop a form that is a minor part of
  // the page.
  const bodyChars = $("body").text().length;
  $("form").each((_, el) => {
    if ($(el).text().length < bodyChars / 2) $(el).remove();
  });
  const root = $("main, article, [role=main]").first();
  const scope = root.length ? root : $("body");

  // Preserve paragraph boundaries so the chunker can split sensibly.
  scope.find("p, h1, h2, h3, h4, h5, h6, li, tr, br, div, section").each((_, el) => {
    $(el).append("\n\n");
  });
  const text = normalize(scope.text());
  const title = $("title").first().text().trim() || null;
  return { text, title, kind: "html" };
}

function normalize(text: string): string {
  return text
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
