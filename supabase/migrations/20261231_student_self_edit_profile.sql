-- ============================================================================
-- Student Self-Edit Profile (Name, Avatar, DOB, Contact, Guardian Info)
-- ============================================================================

-- 1. Link personal student auth profile to their exact public.members record
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS member_id uuid;

CREATE INDEX IF NOT EXISTS idx_profiles_member_id ON public.profiles(member_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'profiles'
      AND con.conname = 'profiles_member_id_fkey'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_member_id_fkey
      FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 2. Add structured date_of_birth column on public.members
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS date_of_birth date;

-- 3. Keep role, is_active, room_id, member_id immutable via self-update RLS
DROP POLICY IF EXISTS "profiles_update_self" ON public.profiles;
CREATE POLICY "profiles_update_self" ON public.profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND is_active = (SELECT p.is_active FROM public.profiles p WHERE p.id = auth.uid())
    AND room_id IS NOT DISTINCT FROM (SELECT p.room_id FROM public.profiles p WHERE p.id = auth.uid())
    AND member_id IS NOT DISTINCT FROM (SELECT p.member_id FROM public.profiles p WHERE p.id = auth.uid())
  );

-- 4. Update claim_student_room_by_code() to link BOTH room_id AND member_id
--    Also lets previously-linked accounts attach member_id if room matches.
CREATE OR REPLACE FUNCTION public.claim_student_room_by_code(p_student_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
  v_is_active boolean;
  v_current_room uuid;
  v_current_member uuid;
  v_code text := UPPER(TRIM(COALESCE(p_student_code, '')));
  v_member record;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('matched', false, 'error', 'UNAUTHORIZED');
  END IF;

  IF v_code = '' THEN
    RETURN jsonb_build_object('matched', false, 'error', 'EMPTY_CODE');
  END IF;

  SELECT role, is_active, room_id, member_id
  INTO v_role, v_is_active, v_current_room, v_current_member
  FROM public.profiles
  WHERE id = v_uid;

  IF v_role IS DISTINCT FROM 'student' OR COALESCE(v_is_active, false) = false THEN
    RETURN jsonb_build_object('matched', false, 'error', 'FORBIDDEN');
  END IF;

  IF v_current_member IS NOT NULL THEN
    RETURN jsonb_build_object('matched', false, 'error', 'ALREADY_LINKED');
  END IF;

  SELECT m.id, m.full_name, m.room_id, r.room_number, b.name AS building_name
  INTO v_member
  FROM public.members m
  LEFT JOIN public.rooms r ON r.id = m.room_id
  LEFT JOIN public.buildings b ON b.id = r.building_id
  WHERE UPPER(TRIM(m.student_code)) = v_code
    AND m.status IN ('active', 'on_leave')
    AND m.room_id IS NOT NULL
  LIMIT 1;

  IF v_member.id IS NULL THEN
    RETURN jsonb_build_object('matched', false, 'error', 'NOT_FOUND');
  END IF;

  IF v_current_room IS NOT NULL AND v_current_room <> v_member.room_id THEN
    RETURN jsonb_build_object('matched', false, 'error', 'ROOM_MISMATCH');
  END IF;

  UPDATE public.profiles
  SET room_id = v_member.room_id,
      member_id = v_member.id,
      full_name = CASE WHEN TRIM(COALESCE(full_name, '')) = '' THEN v_member.full_name ELSE full_name END
  WHERE id = v_uid;

  RETURN jsonb_build_object(
    'matched', true,
    'member_id', v_member.id,
    'full_name', v_member.full_name,
    'room_number', v_member.room_number,
    'building_name', v_member.building_name
  );
END;
$$;

REVOKE ALL ON FUNCTION public.claim_student_room_by_code(text) FROM public;
GRANT EXECUTE ON FUNCTION public.claim_student_room_by_code(text) TO authenticated;

-- 5. Safe RPC for students to edit ONLY their own personal info
--    (cannot touch room_id, status, student_code, role, or roommates)
CREATE OR REPLACE FUNCTION public.update_own_student_profile(
  p_full_name text,
  p_phone text DEFAULT NULL,
  p_date_of_birth date DEFAULT NULL,
  p_province text DEFAULT NULL,
  p_guardian_name text DEFAULT NULL,
  p_guardian_phone text DEFAULT NULL,
  p_guardian_relation text DEFAULT NULL,
  p_emergency_note text DEFAULT NULL,
  p_avatar_url text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
  v_is_active boolean;
  v_member_id uuid;
  v_name text := TRIM(COALESCE(p_full_name, ''));
  v_dob_display text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'UNAUTHORIZED');
  END IF;

  SELECT role, is_active, member_id
  INTO v_role, v_is_active, v_member_id
  FROM public.profiles
  WHERE id = v_uid;

  IF v_role IS DISTINCT FROM 'student' OR COALESCE(v_is_active, false) = false THEN
    RETURN jsonb_build_object('ok', false, 'error', 'FORBIDDEN');
  END IF;

  IF v_member_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'NOT_LINKED');
  END IF;

  IF v_name = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'NAME_REQUIRED');
  END IF;

  v_dob_display := CASE
    WHEN p_date_of_birth IS NOT NULL THEN to_char(p_date_of_birth, 'DD-MM-YYYY')
    ELSE NULL
  END;

  UPDATE public.members
  SET full_name = v_name,
      phone = COALESCE(TRIM(p_phone), phone),
      date_of_birth = p_date_of_birth,
      province = COALESCE(TRIM(p_province), province),
      guardian_name = COALESCE(TRIM(p_guardian_name), guardian_name),
      guardian_phone = COALESCE(TRIM(p_guardian_phone), guardian_phone),
      guardian_relation = COALESCE(TRIM(p_guardian_relation), guardian_relation),
      emergency_note = COALESCE(TRIM(p_emergency_note), emergency_note),
      avatar_url = CASE WHEN p_avatar_url IS NOT NULL THEN NULLIF(TRIM(p_avatar_url), '') ELSE avatar_url END,
      notes = CASE
        WHEN v_dob_display IS NULL THEN notes
        WHEN COALESCE(notes, '') ~ 'วันเกิด:\s*[^|]+' THEN regexp_replace(notes, 'วันเกิด:\s*[^|]+', 'วันเกิด: ' || v_dob_display || ' ')
        WHEN TRIM(COALESCE(notes, '')) = '' THEN 'วันเกิด: ' || v_dob_display
        ELSE 'วันเกิด: ' || v_dob_display || ' | ' || notes
      END,
      updated_at = now()
  WHERE id = v_member_id;

  UPDATE public.profiles
  SET full_name = v_name,
      phone = COALESCE(TRIM(p_phone), phone),
      avatar_url = CASE WHEN p_avatar_url IS NOT NULL THEN NULLIF(TRIM(p_avatar_url), '') ELSE avatar_url END,
      updated_at = now()
  WHERE id = v_uid;

  RETURN jsonb_build_object('ok', true, 'member_id', v_member_id);
END;
$$;

REVOKE ALL ON FUNCTION public.update_own_student_profile(text, text, date, text, text, text, text, text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.update_own_student_profile(text, text, date, text, text, text, text, text, text) TO authenticated;

-- 6. Storage policies: allow authenticated users to upload/update ONLY their own avatar
DROP POLICY IF EXISTS "dorm_files_self_avatar_insert" ON storage.objects;
CREATE POLICY "dorm_files_self_avatar_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'dorm-files'
    AND (storage.foldername(name))[1] = 'avatars'
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

DROP POLICY IF EXISTS "dorm_files_self_avatar_update" ON storage.objects;
CREATE POLICY "dorm_files_self_avatar_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'dorm-files'
    AND (storage.foldername(name))[1] = 'avatars'
    AND (storage.foldername(name))[2] = auth.uid()::text
  );
