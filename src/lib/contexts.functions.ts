import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseContexts, type WordContext } from "./word-contexts";
import { primaryMeaning } from "./vocab";

/**
 * Looks up the other meanings of one of the user's words (in different contexts)
 * and stores them on the word. Results are shared between users through the cache.
 */
export const generateWordContexts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { wordId: string }) => {
    const wordId = String(input?.wordId ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(wordId)) throw new Error("Invalid word");
    return { wordId };
  })
  .handler(async ({ data, context }): Promise<WordContext[]> => {
    const { supabase, userId } = context;
    const { data: row, error } = await supabase
      .from("words")
      .select("id, word, vietnamese_meaning, contexts")
      .eq("id", data.wordId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    if (!row) throw new Error("Word not found");

    const existing = parseContexts(row.contexts);
    if (existing) return existing;

    const word = row.word.trim().toLowerCase();
    const cacheKey = `contexts-v2:${word}`;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: cached } = await supabaseAdmin
      .from("word_details_cache")
      .select("payload")
      .eq("word", cacheKey)
      .maybeSingle();

    let contexts = parseContexts(cached?.payload);
    if (!contexts) {
      const { fetchWordContexts } = await import("./contexts.server");
      contexts = await fetchWordContexts(word, primaryMeaning(row.vietnamese_meaning));
      await supabaseAdmin
        .from("word_details_cache")
        .upsert({ word: cacheKey, payload: contexts }, { onConflict: "word" });
    }

    const { error: uErr } = await supabase
      .from("words")
      .update({ contexts })
      .eq("id", row.id)
      .eq("user_id", userId);
    if (uErr) throw uErr;
    return contexts;
  });
