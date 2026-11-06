const TARGET_CHARS = 1800; // roughly 450 tokens
const OVERLAP_CHARS = 200;

export function chunkText(text: string): string[] {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  const flush = () => {
    if (current.trim()) chunks.push(current.trim());
    current = current.slice(-OVERLAP_CHARS);
  };

  for (const para of paragraphs) {
    if (para.length > TARGET_CHARS) {
      // Split oversized paragraphs on sentence boundaries.
      for (const sentence of para.split(/(?<=[.!?])\s+/)) {
        if (current.length + sentence.length > TARGET_CHARS) flush();
        current += (current ? " " : "") + sentence;
      }
      continue;
    }
    if (current.length + para.length > TARGET_CHARS) flush();
    current += (current ? "\n\n" : "") + para;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}
