import { describe, expect, test } from "bun:test";
import { findExistingWord, primaryMeaning } from "./vocab";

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

describe("a word shows only one meaning", () => {
  test("extra senses and notes are left for the contexts section", () => {
    expect(primaryMeaning("Quá trình sửa soạn, chải chuốt cá nhân (nghĩa cổ/văn học SAT); nhà vệ sinh (nghĩa thông dụng)"))
      .toBe("Quá trình sửa soạn, chải chuốt cá nhân");
    expect(primaryMeaning("giảm nhẹ, làm dịu")).toBe("giảm nhẹ, làm dịu");
    expect(primaryMeaning(null)).toBeNull();
  });
});
