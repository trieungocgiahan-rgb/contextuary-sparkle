import { describe, expect, test } from "bun:test";
import { findExistingWord } from "./vocab";

describe("adding a word that is already in the list", () => {
  const words = [{ id: "1", word: "Ubiquitous" }, { id: "2", word: "ephemeral" }];
  test("is detected regardless of case and spaces", () => {
    expect(findExistingWord(words, "  ubiquitous ")?.id).toBe("1");
    expect(findExistingWord(words, "EPHEMERAL")?.id).toBe("2");
  });
  test("a new word is not reported as already added", () => {
    expect(findExistingWord(words, "ephemera")).toBeNull();
    expect(findExistingWord(words, "")).toBeNull();
  });
});
