DROP POLICY IF EXISTS "sat_words readable by all" ON public.sat_words;

CREATE POLICY "sat_words readable by signed-in users"
  ON public.sat_words
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) IS NOT NULL);

REVOKE SELECT ON public.sat_words FROM anon;