-- ============================================================================
-- Online Maintenance Requests (maintenance_requests)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.maintenance_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  reported_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'other'
    CHECK (category IN ('plumbing', 'electrical', 'ac_fan', 'furniture', 'other')),
  priority text NOT NULL DEFAULT 'medium'
    CHECK (priority IN ('low', 'medium', 'high')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_progress', 'resolved', 'cancelled')),
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_maintenance_requests_room_id
  ON public.maintenance_requests(room_id);

CREATE INDEX IF NOT EXISTS idx_maintenance_requests_status
  ON public.maintenance_requests(status);

CREATE INDEX IF NOT EXISTS idx_maintenance_requests_created_at
  ON public.maintenance_requests(created_at DESC);

CREATE OR REPLACE FUNCTION public.set_maintenance_requests_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_maintenance_requests_updated_at ON public.maintenance_requests;
CREATE TRIGGER trg_maintenance_requests_updated_at
  BEFORE UPDATE ON public.maintenance_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.set_maintenance_requests_updated_at();

ALTER TABLE public.maintenance_requests ENABLE ROW LEVEL SECURITY;

-- Students can SELECT only their own room's requests; staff/admin can SELECT all
DROP POLICY IF EXISTS "maintenance_requests_select" ON public.maintenance_requests;
CREATE POLICY "maintenance_requests_select" ON public.maintenance_requests
  FOR SELECT USING (
    public.current_user_role() IN ('super_admin', 'admin', 'staff')
    OR (
      public.current_user_role() = 'student'
      AND room_id = public.current_user_room_id()
    )
  );

-- Students can INSERT only for their own room; staff/admin can INSERT any
DROP POLICY IF EXISTS "maintenance_requests_insert" ON public.maintenance_requests;
CREATE POLICY "maintenance_requests_insert" ON public.maintenance_requests
  FOR INSERT WITH CHECK (
    public.current_user_role() IN ('super_admin', 'admin', 'staff')
    OR (
      public.current_user_role() = 'student'
      AND room_id = public.current_user_room_id()
    )
  );

-- Staff/admin can UPDATE all maintenance requests
DROP POLICY IF EXISTS "maintenance_requests_update_staff" ON public.maintenance_requests;
CREATE POLICY "maintenance_requests_update_staff" ON public.maintenance_requests
  FOR UPDATE
  USING (public.current_user_role() IN ('super_admin', 'admin', 'staff'))
  WITH CHECK (public.current_user_role() IN ('super_admin', 'admin', 'staff'));

-- Staff/admin can DELETE all maintenance requests
DROP POLICY IF EXISTS "maintenance_requests_delete_staff" ON public.maintenance_requests;
CREATE POLICY "maintenance_requests_delete_staff" ON public.maintenance_requests
  FOR DELETE USING (public.current_user_role() IN ('super_admin', 'admin', 'staff'));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.maintenance_requests TO authenticated;
