-- ============================================================================
-- Recover missing NHÀ 3 TT 142-161 checked (✓) students (2026-12-31)
-- - Reactivates 3 previously checked_out students confirmed checked (✓):
--   PA0490010 (401), P2369555 (404), P3329665 (404)
-- - Inserts/upserts 13 newly recovered students (NHÀ 3 / 402, 403, 404)
-- - Safely bumps capacity temporarily, then restores GREATEST(6, actual_occ)
-- ============================================================================
DO $$
DECLARE
  v_bld_3 uuid;
  v_room_id uuid;
  rec record;
BEGIN
  SELECT id INTO v_bld_3 FROM public.buildings WHERE code ~* '(^|\D)3$' OR name ~* '(^|\D)3$' ORDER BY created_at LIMIT 1;
  IF v_bld_3 IS NULL THEN
    RAISE EXCEPTION 'Building 3 not found';
  END IF;

  -- Temporarily raise capacity for target rooms to avoid sync_room_occupancy() errors
  UPDATE public.rooms SET capacity = 50 WHERE building_id = v_bld_3 AND (room_number IN ('401','402','403','404') OR room_number ~ '(^|\D)(401|402|403|404)$');

  -- Reactivate 3 confirmed-checked legacy students
  UPDATE public.members SET status = 'active', updated_at = now() WHERE student_code IN ('PA0490010', 'P2369555', 'P3329665');

  -- Upsert 13 newly recovered students
  FOR rec IN
    SELECT * FROM (VALUES
      ('P2756908', 'Chansaysamout Eacksavang', 'male', 'Lào', '', '402', DATE '2026-10-20', 'วันเกิด: 09-09-1988 | Dự bị tiếng Việt | B Hồi người Việt'),
      ('P2752521', 'Thanelangsy Keota', 'male', 'Lào', '', '402', DATE '2026-10-20', 'วันเกิด: 25-09-1990 | Chính quy'),
      ('P2756910', 'Voeninthvong Khamsone', 'male', 'Lào', '', '402', DATE '2026-10-20', 'วันเกิด: 23-08-1992 | Chính quy'),
      ('P1587935', 'Sisanay Douangchantha', 'male', 'Lào', '', '402', DATE '2026-10-20', 'วันเกิด: 24-11-1980 | Chính quy'),
      ('PA0470333', 'Vongsa Phounsavanh', 'male', 'Lào', '', '402', DATE '2026-10-20', 'วันเกิด: 03-09-1988 | Chính quy | HB Đắk Lắk'),
      ('P2740079', 'Monmabath Beng', 'male', 'Lào', '', '403', DATE '2026-10-20', 'วันเกิด: 06-01-2001 | Chính quy'),
      ('P3104066', 'Keouanheuan Sythanonsai', 'male', 'Lào', '', '403', DATE '2026-10-20', 'วันเกิด: 04-04-1987 | Chính quy'),
      ('P2464425', 'Khoonbouppouminr Daosadeth', 'male', 'Lào', '', '403', DATE '2026-10-20', 'วันเกิด: 13-12-1983 | Chính quy'),
      ('P2426969', 'Kongmanivong Bounyong', 'male', 'Lào', '', '403', DATE '2026-10-20', 'วันเกิด: 20-06-1983 | Chính quy'),
      ('P3435614', 'Sypharath Soulixay', 'male', 'Lào', '', '403', DATE '2026-10-20', 'วันเกิด: 22-10-1991 | Chính quy'),
      ('P2819181', 'Navongsa Kietthisai', 'male', 'Lào', '', '404', DATE '2026-10-20', 'วันเกิด: 09-12-2005 | Chính quy'),
      ('P2682391', 'Inphengthavong Thanakone', 'male', 'Lào', '', '404', DATE '2026-10-20', 'วันเกิด: 19-11-2007 | Chính quy'),
      ('P3389141', 'Vorvongchit Phetmixay', 'male', 'Lào', '', '404', DATE '2026-10-20', 'วันเกิด: 01-06-2007 | Chính quy')
    ) AS st(student_code, full_name, gender, country, province, r_num, check_in, notes)
  LOOP
    SELECT id INTO v_room_id FROM public.rooms
      WHERE building_id = v_bld_3 AND (room_number = rec.r_num OR room_number ~ ('(^|\D)' || rec.r_num || '$')) LIMIT 1;
    INSERT INTO public.members (student_code, full_name, gender, country, province, phone, room_id, check_in_date, status, notes)
    VALUES (rec.student_code, rec.full_name, rec.gender, rec.country, rec.province, '', v_room_id, rec.check_in, 'active', rec.notes)
    ON CONFLICT (student_code) DO UPDATE SET
      full_name = EXCLUDED.full_name,
      room_id = EXCLUDED.room_id,
      status = 'active',
      notes = EXCLUDED.notes,
      updated_at = now();
  END LOOP;

  -- Restore capacity to GREATEST(6, actual active/on_leave occupancy) and refresh status
  UPDATE public.rooms r SET capacity = GREATEST(6, (SELECT COUNT(*) FROM public.members m WHERE m.room_id = r.id AND m.status IN ('active', 'on_leave')))
    WHERE r.building_id = v_bld_3 AND (r.room_number IN ('401','402','403','404') OR r.room_number ~ '(^|\D)(401|402|403|404)$');

  UPDATE public.rooms r SET status = CASE
    WHEN r.status = 'maintenance' THEN 'maintenance'
    WHEN (SELECT COUNT(*) FROM public.members m WHERE m.room_id = r.id AND m.status IN ('active', 'on_leave')) >= r.capacity THEN 'full'
    ELSE 'available'
  END WHERE r.building_id = v_bld_3 AND (r.room_number IN ('401','402','403','404') OR r.room_number ~ '(^|\D)(401|402|403|404)$');
END $$;
