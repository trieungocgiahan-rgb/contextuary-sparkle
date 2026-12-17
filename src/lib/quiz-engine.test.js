import { describe, expect, test } from "bun:test";
import { buildContextMeaning } from "./quiz-engine";

const base = {
  ipa: null, nuance_note: null, examples: [], collocations: [], synonyms: [], antonyms: [],
  memory_hint: null, status: "new", tag_id: null, part_of_speech: "verb", is_favorite: false,
  created_at: "2026-01-01T00:00:00Z",
};
const qualify = {
  ...base, id: "w1", word: "qualify", vietnamese_meaning: "đủ điều kiện",
  contexts: [
    { label: "to limit a statement", part_of_speech: "verb", vietnamese_meaning: "nói giảm, giới hạn lại (một nhận định)", example: "The author qualifies her claim by noting two exceptions.", pitfall: "Dễ hiểu nhầm là 'đủ điều kiện'." },
  ],
};
const fallback = ["a", "b", "c", "d"].map((x) => ({ word: `word${x}`, vietnamese_meaning: `nghĩa ${x}`, part_of_speech: "verb" }));

describe("meaning-in-context questions", () => {
  test("ask for the meaning used in the sentence and offer the familiar meaning as a trap", () => {
    const [q] = buildContextMeaning(qualify, { library: [qualify], fallback });
    expect(q.type).toBe("context_meaning");
    expect(q.prompt).toContain("The author qualifies her claim");
    expect(q.options).toHaveLength(4);
    expect(q.options[q.answer_index]).toBe("nói giảm, giới hạn lại (một nhận định)");
    expect(q.options).toContain("đủ điều kiện");
    expect(q.note).toBe("Dễ hiểu nhầm là 'đủ điều kiện'.");
  });
  test("a word without other meanings gets no such question", () => {
    expect(buildContextMeaning({ ...qualify, contexts: null }, { library: [], fallback })).toEqual([]);
    expect(buildContextMeaning({ ...qualify, contexts: [] }, { library: [], fallback })).toEqual([]);
  });
});
