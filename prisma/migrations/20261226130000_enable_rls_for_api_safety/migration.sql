-- The application uses Prisma with a server-side database connection.
-- Supabase's exposed Data API must not be able to read/write application tables
-- directly with the anon/publishable key. No client-side policies are granted.
DO $$
DECLARE t RECORD;
BEGIN
  FOR t IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename <> '_prisma_migrations'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END
$;

ALTER TABLE IF EXISTS public."_prisma_migrations" ENABLE ROW LEVEL SECURITY;
