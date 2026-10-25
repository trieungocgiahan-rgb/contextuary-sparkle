CREATE TABLE public.word_details_cache (
  word text PRIMARY KEY,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.word_details_cache TO service_role;
ALTER TABLE public.word_details_cache ENABLE ROW LEVEL SECURITY;