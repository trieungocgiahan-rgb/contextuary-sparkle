// Server-only: asks the AI for the other meanings of a word in different contexts.
import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import { parseContexts, type WordContext } from "./word-contexts";

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["contexts"],
  properties: {
    contexts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "part_of_speech", "vietnamese_meaning", "example", "pitfall"],
        properties: {
          label: { type: "string" },
          part_of_speech: { type: "string" },
          vietnamese_meaning: { type: "string" },
          example: { type: "string" },
          pitfall: { type: "string" },
        },
      },
    },
  },
} as const;

export async function fetchWordContexts(word: string, knownMeaning: string | null): Promise<WordContext[]> {
  const prompt = `English word: "${word}"
Meaning the learner already knows (Vietnamese): ${knownMeaning ? `"${knownMeaning}"` : "(unknown)"}

List the OTHER meanings of "${word}" that a Vietnamese high-school student preparing for the SAT is likely to meet in reading passages and is likely to misread because they only know the meaning above.

Rules:
- If the known meaning is a rare, literary or older sense, the FIRST sense you return must be the common everyday meaning, and its label must start with "Common meaning:".
- Return 1 to 4 senses, most useful first. Each sense must be clearly different from the known meaning and from each other. Include a different part of speech when it exists.
- If the word really has only one meaning, return an empty list. Never invent a sense.
- label: a short English gloss of the sense (max 8 words).
- part_of_speech: noun, verb, adjective or adverb.
- vietnamese_meaning: one short Vietnamese line for this sense.
- example: one SAT-style English sentence that uses "${word}" (or a natural inflection) in exactly this sense, where the context makes the sense clear.
- pitfall: 1-2 short Vietnamese sentences that say how a student would wrongly read the word in that sentence, and which clue in the context shows the right meaning.`;

  let text = "";
  try {
    const stream = await streamResponse({
      model: "openai/gpt-6.1-sol",
      instructions: "You are a bilingual English-Vietnamese SAT vocabulary tutor. Be accurate and concise.",
      input: [{ role: "user", content: prompt }],
      text: { format: { type: "json_schema", name: "word_contexts", schema: SCHEMA, strict: true } },
    });
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") text += event.delta;
    }
  } catch (err) {
    if (err instanceof GatewayError) {
      console.error("word contexts lookup failed", err.code, err.httpStatus);
      if (err.httpStatus === 402) throw new Error("AI credits have run out. Please try again later.");
      if (err.httpStatus === 429) throw new Error("Too many requests right now. Please try again in a moment.");
      throw new Error("Couldn't look up other meanings. Please try again.");
    }
    throw err;
  }

  let parsed: unknown;
  try {
    parsed = (JSON.parse(text) as { contexts?: unknown }).contexts;
  } catch {
    throw new Error("Couldn't look up other meanings. Please try again.");
  }
  const contexts = parseContexts(parsed);
  if (!contexts) throw new Error("Couldn't look up other meanings. Please try again.");
  return contexts.slice(0, 4);
}
