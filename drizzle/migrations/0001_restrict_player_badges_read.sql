DROP POLICY IF EXISTS "Guests read badges" ON public.player_badges;
DROP POLICY IF EXISTS "Players read badges" ON public.player_badges;
REVOKE SELECT ON public.player_badges FROM anon;
CREATE POLICY "Read own badges or admin" ON public.player_badges
  FOR SELECT TO authenticated
  USING ((user_id = (SELECT auth.uid())) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));