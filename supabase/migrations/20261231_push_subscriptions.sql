-- ============================================================================
-- Web Push Notification Subscriptions (2026-12-31)
-- Supports scoped announcements (all / building / room) with strict RLS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  room_id uuid REFERENCES public.rooms(id) ON DELETE SET NULL,
  building_id uuid REFERENCES public.buildings(id) ON DELETE SET NULL,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_subs_user_id ON public.push_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_push_subs_building_id ON public.push_subscriptions(building_id);
CREATE INDEX IF NOT EXISTS idx_push_subs_room_id ON public.push_subscriptions(room_id);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "push_subs_select" ON public.push_subscriptions;
CREATE POLICY "push_subs_select" ON public.push_subscriptions
  FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    OR public.current_user_role() IN ('super_admin', 'admin')
  );

DROP POLICY IF EXISTS "push_subs_insert_self" ON public.push_subscriptions;
CREATE POLICY "push_subs_insert_self" ON public.push_subscriptions
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "push_subs_update_self" ON public.push_subscriptions;
CREATE POLICY "push_subs_update_self" ON public.push_subscriptions
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "push_subs_delete" ON public.push_subscriptions;
CREATE POLICY "push_subs_delete" ON public.push_subscriptions
  FOR DELETE TO authenticated
  USING (
    auth.uid() = user_id
    OR public.current_user_role() IN ('super_admin', 'admin')
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
