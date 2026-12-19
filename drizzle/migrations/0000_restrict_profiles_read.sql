CREATE FUNCTION public.ranking_rows()
RETURNS TABLE (id uuid, display_name text, best_time_ms integer, equipped_skin text, "position" integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id,
         p.display_name,
         p.best_time_ms,
         p.equipped_skin,
         (row_number() OVER (ORDER BY p.best_time_ms DESC, p.created_at, p.id))::integer
  FROM public.profiles p
  WHERE p.best_time_ms > 0
$$;

REVOKE EXECUTE ON FUNCTION public.ranking_rows() FROM public;
GRANT EXECUTE ON FUNCTION public.ranking_rows() TO anon, authenticated, service_role;

CREATE OR REPLACE VIEW public.ranking WITH (security_invoker = true) AS
  SELECT r.id, r.display_name, r.best_time_ms, r.equipped_skin, r."position"
  FROM public.ranking_rows() r;

GRANT SELECT ON public.ranking TO anon, authenticated;

DROP POLICY "Anyone reads profiles" ON public.profiles;

CREATE POLICY "Read own profile or admin" ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::app_role))
  );

REVOKE SELECT ON public.profiles FROM anon;