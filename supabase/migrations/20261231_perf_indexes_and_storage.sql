-- ============================================================================
-- Performance Indexes & Profile Photo Storage Optimization (2026-12-31)
-- ============================================================================

-- 1. High-impact composite & functional indexes for fast queries at scale
CREATE INDEX IF NOT EXISTS idx_members_status_room
  ON public.members (status, room_id);

CREATE INDEX IF NOT EXISTS idx_members_upper_code
  ON public.members ((UPPER(TRIM(student_code))));

CREATE INDEX IF NOT EXISTS idx_attendance_recorded_desc
  ON public.attendance_logs (recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_attendance_member_recorded
  ON public.attendance_logs (member_id, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_payments_status_month
  ON public.payments (status, billing_month DESC);

CREATE INDEX IF NOT EXISTS idx_payments_room_month
  ON public.payments (room_id, billing_month DESC);

CREATE INDEX IF NOT EXISTS idx_announcements_pinned_published
  ON public.announcements (is_pinned DESC, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_violations_status_occurred
  ON public.violations (status, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_profiles_role_active
  ON public.profiles (role, is_active);

-- 2. Optimize `dorm-files` Storage bucket for massive avatar capacity
--    Client compresses every photo to ~25-50 KB WebP, allowing 20,000+ photos
--    inside Supabase's free 1 GB tier while still accepting clean 10 MB uploads.
UPDATE storage.buckets
SET public = true,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY[
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'application/pdf'
    ]
WHERE id = 'dorm-files';

-- 3. Allow authenticated users to delete ONLY their own old avatar files
--    (prevents orphan avatar buildup and keeps storage lean)
DROP POLICY IF EXISTS "dorm_files_self_avatar_delete" ON storage.objects;
CREATE POLICY "dorm_files_self_avatar_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'dorm-files'
    AND (storage.foldername(name))[1] = 'avatars'
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

-- 4. Update statistics planner immediately
ANALYZE public.members;
ANALYZE public.rooms;
ANALYZE public.buildings;
ANALYZE public.profiles;
ANALYZE public.attendance_logs;
ANALYZE public.payments;
ANALYZE public.announcements;
ANALYZE public.violations;
