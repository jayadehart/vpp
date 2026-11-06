import { requireEnv } from "./env";

// Changing the model usually changes the dimension. db/schema.sql must match.
export const EMBEDDING_MODEL = "voyage-3.5-lite";
export const EMBEDDING_DIMENSIONS = 1024;

const BATCH_SIZE = 64;

type VoyageResponse = {
  data: Array<{ embedding: number[]; index: number }>;
};

export async function embed(
  texts: string[],
  inputType: "document" | "query",
): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    const res = await fetch("https://api.voyageai.com/v1/embeddings", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${requireEnv("VOYAGE_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        input: batch,
        model: EMBEDDING_MODEL,
        input_type: inputType,
        output_dimension: EMBEDDING_DIMENSIONS,
      }),
    });
    if (!res.ok) {
      throw new Error(`Voyage embeddings failed: ${res.status} ${await res.text()}`);
    }
    const json = (await res.json()) as VoyageResponse;
    const sorted = [...json.data].sort((a, b) => a.index - b.index);
    out.push(...sorted.map((d) => d.embedding));
  }
  return out;
}

export async function embedQuery(text: string): Promise<number[]> {
  const [vec] = await embed([text], "query");
  return vec;
}

/** pgvector accepts the JSON array text form, e.g. "[0.1,0.2]". */
export function toVectorLiteral(vec: number[]): string {
  return JSON.stringify(vec);
}
