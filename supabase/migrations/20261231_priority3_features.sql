-- ============================================================================
-- Priority 3 Dormitory Features (2026-12-31)
--   1. room_transfer_history (audit trail of student room changes)
--   2. Guardian / Emergency Contact fields on public.members
--   3. dorm_events (shared dormitory activity & inspection calendar)
--   4. audit_logs (admin/staff action audit log)
--   5. notification_settings (LINE / Telegram / Email auto-notification config)
-- Safe & Idempotent: safe to run multiple times
-- ============================================================================

-- 1. Room Transfer History
CREATE TABLE IF NOT EXISTS public.room_transfer_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  from_room_id uuid REFERENCES public.rooms(id) ON DELETE SET NULL,
  to_room_id uuid REFERENCES public.rooms(id) ON DELETE SET NULL,
  reason text NOT NULL DEFAULT '',
  transferred_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  transferred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_room_transfer_history_member ON public.room_transfer_history(member_id, transferred_at DESC);
ALTER TABLE public.room_transfer_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "room_transfer_history_select_staff" ON public.room_transfer_history;
CREATE POLICY "room_transfer_history_select_staff" ON public.room_transfer_history
  FOR SELECT USING (public.current_user_role() IN ('super_admin', 'admin', 'staff'));

DROP POLICY IF EXISTS "room_transfer_history_insert_staff" ON public.room_transfer_history;
CREATE POLICY "room_transfer_history_insert_staff" ON public.room_transfer_history
  FOR INSERT WITH CHECK (public.current_user_role() IN ('super_admin', 'admin', 'staff'));

DROP POLICY IF EXISTS "room_transfer_history_delete_admin" ON public.room_transfer_history;
CREATE POLICY "room_transfer_history_delete_admin" ON public.room_transfer_history
  FOR DELETE USING (public.current_user_role() IN ('super_admin', 'admin'));

GRANT SELECT, INSERT, DELETE ON public.room_transfer_history TO authenticated;

-- 2. Guardian & Emergency Contact Columns on public.members
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS guardian_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS guardian_phone text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS guardian_relation text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS emergency_note text NOT NULL DEFAULT '';

-- 3. Dormitory Events Calendar
CREATE TABLE IF NOT EXISTS public.dorm_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  event_type text NOT NULL DEFAULT 'activity'
    CHECK (event_type IN ('inspection', 'cleaning', 'holiday', 'meeting', 'activity', 'other')),
  event_date date NOT NULL,
  start_time text NOT NULL DEFAULT '',
  end_time text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  target_scope text NOT NULL DEFAULT 'all'
    CHECK (target_scope IN ('all', 'building', 'room')),
  target_building_id uuid REFERENCES public.buildings(id) ON DELETE SET NULL,
  target_room_id uuid REFERENCES public.rooms(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dorm_events_date ON public.dorm_events(event_date);
ALTER TABLE public.dorm_events ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_dorm_events_updated ON public.dorm_events;
CREATE TRIGGER trg_dorm_events_updated
  BEFORE UPDATE ON public.dorm_events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP POLICY IF EXISTS "dorm_events_select" ON public.dorm_events;
CREATE POLICY "dorm_events_select" ON public.dorm_events
  FOR SELECT USING (
    public.current_user_role() IN ('super_admin', 'admin', 'staff')
    OR (
      public.current_user_role() = 'student'
      AND (
        target_scope = 'all'
        OR (
          target_scope = 'building'
          AND target_building_id = (
            SELECT r.building_id FROM public.rooms r WHERE r.id = public.current_user_room_id()
          )
        )
        OR (
          target_scope = 'room'
          AND target_room_id = public.current_user_room_id()
        )
      )
    )
  );

DROP POLICY IF EXISTS "dorm_events_insert_staff" ON public.dorm_events;
CREATE POLICY "dorm_events_insert_staff" ON public.dorm_events
  FOR INSERT WITH CHECK (public.current_user_role() IN ('super_admin', 'admin', 'staff'));

DROP POLICY IF EXISTS "dorm_events_update_staff" ON public.dorm_events;
CREATE POLICY "dorm_events_update_staff" ON public.dorm_events
  FOR UPDATE
  USING (public.current_user_role() IN ('super_admin', 'admin', 'staff'))
  WITH CHECK (public.current_user_role() IN ('super_admin', 'admin', 'staff'));

DROP POLICY IF EXISTS "dorm_events_delete_staff" ON public.dorm_events;
CREATE POLICY "dorm_events_delete_staff" ON public.dorm_events
  FOR DELETE USING (public.current_user_role() IN ('super_admin', 'admin', 'staff'));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.dorm_events TO authenticated;

-- 4. Admin / Staff Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name text NOT NULL DEFAULT '',
  actor_role text NOT NULL DEFAULT '',
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, created_at DESC);
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "audit_logs_select_admin" ON public.audit_logs;
CREATE POLICY "audit_logs_select_admin" ON public.audit_logs
  FOR SELECT USING (public.current_user_role() IN ('super_admin', 'admin'));

DROP POLICY IF EXISTS "audit_logs_insert_staff" ON public.audit_logs;
CREATE POLICY "audit_logs_insert_staff" ON public.audit_logs
  FOR INSERT WITH CHECK (
    public.current_user_role() IN ('super_admin', 'admin', 'staff')
    AND (actor_id IS NULL OR actor_id = auth.uid())
  );

GRANT SELECT, INSERT ON public.audit_logs TO authenticated;

-- 5. External Notification Settings (Admin-only to protect tokens/webhooks)
CREATE TABLE IF NOT EXISTS public.notification_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel text NOT NULL UNIQUE CHECK (channel IN ('telegram', 'line', 'email')),
  enabled boolean NOT NULL DEFAULT false,
  webhook_url text NOT NULL DEFAULT '',
  target_chat_id text NOT NULL DEFAULT '',
  notify_announcements boolean NOT NULL DEFAULT true,
  notify_bills boolean NOT NULL DEFAULT true,
  notify_contract_expiry boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notification_settings ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_notification_settings_updated ON public.notification_settings;
CREATE TRIGGER trg_notification_settings_updated
  BEFORE UPDATE ON public.notification_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP POLICY IF EXISTS "notification_settings_admin_all" ON public.notification_settings;
CREATE POLICY "notification_settings_admin_all" ON public.notification_settings
  FOR ALL
  USING (public.current_user_role() IN ('super_admin', 'admin'))
  WITH CHECK (public.current_user_role() IN ('super_admin', 'admin'));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_settings TO authenticated;
