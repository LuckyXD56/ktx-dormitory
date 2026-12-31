-- ============================================================================
-- Student Self-Registration & Secure Room Claiming (2026-12-31)
-- ============================================================================

-- 1. Harden handle_new_user(): ALWAYS default new self-registered users to 'student'
--    (first user ever in an empty DB remains 'super_admin').
--    Admin/staff promotion happens strictly via admin-only RLS / server API.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  has_existing_profile boolean;
  assigned_role text;
  meta_room_id uuid;
BEGIN
  SELECT EXISTS (SELECT 1 FROM public.profiles) INTO has_existing_profile;

  IF NOT has_existing_profile THEN
    assigned_role := 'super_admin';
  ELSE
    assigned_role := 'student';
  END IF;

  BEGIN
    meta_room_id := NULLIF(NEW.raw_user_meta_data->>'room_id', '')::uuid;
  EXCEPTION WHEN OTHERS THEN
    meta_room_id := NULL;
  END;

  INSERT INTO public.profiles (id, email, full_name, role, room_id, preferred_language)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(COALESCE(NEW.email, 'User'), '@', 1)),
    assigned_role,
    CASE WHEN assigned_role = 'student' THEN meta_room_id ELSE NULL END,
    CASE WHEN NEW.raw_user_meta_data->>'preferred_language' IN ('th', 'vi', 'en', 'zh', 'lo')
         THEN NEW.raw_user_meta_data->>'preferred_language'
         ELSE 'th' END
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- 2. RPC for a newly registered student to link their own account to their room
--    using their student_code / passport number (only when room_id IS NULL).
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
  v_code text := UPPER(TRIM(COALESCE(p_student_code, '')));
  v_member record;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('matched', false, 'error', 'UNAUTHORIZED');
  END IF;

  IF v_code = '' THEN
    RETURN jsonb_build_object('matched', false, 'error', 'EMPTY_CODE');
  END IF;

  SELECT role, is_active, room_id
  INTO v_role, v_is_active, v_current_room
  FROM public.profiles
  WHERE id = v_uid;

  IF v_role IS DISTINCT FROM 'student' OR COALESCE(v_is_active, false) = false THEN
    RETURN jsonb_build_object('matched', false, 'error', 'FORBIDDEN');
  END IF;

  IF v_current_room IS NOT NULL THEN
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

  UPDATE public.profiles
  SET room_id = v_member.room_id,
      full_name = CASE WHEN TRIM(COALESCE(full_name, '')) = '' THEN v_member.full_name ELSE full_name END
  WHERE id = v_uid;

  RETURN jsonb_build_object(
    'matched', true,
    'full_name', v_member.full_name,
    'room_number', v_member.room_number,
    'building_name', v_member.building_name
  );
END;
$$;

REVOKE ALL ON FUNCTION public.claim_student_room_by_code(text) FROM public;
GRANT EXECUTE ON FUNCTION public.claim_student_room_by_code(text) TO authenticated;
