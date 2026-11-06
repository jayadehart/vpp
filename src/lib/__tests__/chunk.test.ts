import { describe, expect, it } from "vitest";
import { chunkText } from "../chunk";

describe("chunkText", () => {
  it("returns a single chunk for short text", () => {
    expect(chunkText("Hello world.\n\nSecond paragraph.")).toEqual(["Hello world.\n\nSecond paragraph."]);
  });

  it("splits long text into bounded chunks with overlap", () => {
    const para = "This is a sentence about virtual power plants. ".repeat(20).trim();
    const text = Array.from({ length: 6 }, () => para).join("\n\n");
    const chunks = chunkText(text);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(2200);
    // Overlap: the tail of one chunk is carried into the start of the next.
    const tail = chunks[0].slice(-40);
    expect(chunks[1].slice(0, 300)).toContain(tail);
  });

  it("drops empty paragraphs", () => {
    expect(chunkText("\n\n\n  \n\nOnly one.\n\n\n")).toEqual(["Only one."]);
  });
});
