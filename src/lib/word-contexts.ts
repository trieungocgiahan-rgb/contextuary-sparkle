// Other meanings of a word in different contexts. Client-safe types and parsing.

export type WordContext = {
  /** Short English gloss of this sense, e.g. "to limit or soften a statement". */
  label: string;
  part_of_speech: string;
  vietnamese_meaning: string;
  /** English sentence that uses the word in this sense. */
  example: string;
  /** Vietnamese note: where learners usually misread the word in this context. */
  pitfall: string;
};

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

/** Reads stored contexts; returns null when the word was never looked up. */
export function parseContexts(raw: unknown): WordContext[] | null {
  if (!Array.isArray(raw)) return null;
  const out: WordContext[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const c: WordContext = {
      label: str(r["label"]),
      part_of_speech: str(r["part_of_speech"]),
      vietnamese_meaning: str(r["vietnamese_meaning"]),
      example: str(r["example"]),
      pitfall: str(r["pitfall"]),
    };
    if (c.vietnamese_meaning && c.example) out.push(c);
  }
  return out;
}
