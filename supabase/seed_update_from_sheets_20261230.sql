-- ============================================================================
-- Update KTX Dormitory Students from 14 Paper Roster Sheets (2026-12-30)
-- Total included unique students: 398
--   - Checked (✓): 359
--   - Handwritten room/building (N1/N2/N3): 39
--   - Skipped (no checkmark): 25 (NOT inserted)
-- Safe & Idempotent: upgrades KTX-SAL placeholders in-place, ensures rooms/
-- capacity exist, and upserts every checked/assigned student by passport.
-- ============================================================================
DO $$
DECLARE
  v_bld_1 uuid;
  v_bld_2 uuid;
  v_bld_3 uuid;
  v_bld_id uuid;
  v_room_id uuid;
  v_other_occ integer;
  rec record;
  v_imported_codes text[] := ARRAY['P3448483', 'P3108807', 'P3044109', 'P3384609', 'PA0620647', 'PA0623461', 'PA0601012', 'P3609034', 'PA0530322', 'PA0571115', 'P2881373', 'P3523503', 'PA0554468', 'PA0592397', 'PA0598097', 'PA0533684', 'PA0578207', 'PA0573152', 'PA0622689', 'PA0622739', 'PA0622740', 'PA0622730', 'PA0622729', 'PA0622728', 'P3435615', 'P3435616', 'P3029936', 'P3034867', 'PA0219499', 'P3451821', 'P3453888', 'P3457795', 'P2757317', 'PA0293159', 'P3453558', '760600242', '675874382', '778602791', '764610998', '665092562', '668351029', '776184581', '769935613', '666215492', '779154434', '762788567', 'ES4824035', 'ML160824', 'W1154229', '770037462', 'P2941453', 'PA0538663', 'PA0548946', 'P3227824', 'PA0563991', 'PA0567698', 'P2866401', 'PA0590959', 'P2837071', 'PA0543975', 'PA0601324', 'PA0601322', 'P2602205', 'PA0436342', 'PA0379739', 'P3140878', 'P2756759', 'PA0505145', 'P3124229', 'PA0506579', 'P3054173', 'P2903852', 'P3346754', 'P3032568', 'P3395496', 'P3067889', 'P3039340', 'PA0432112', 'P3126993', 'P3132175', 'PA0603264', 'P3398581', 'P2070503', 'PA0508789', 'PA0623458', 'PA0584959', 'PA0585699', 'PA0615564', 'PA0589807', 'PA0582718', 'PA0616333', 'PA0601964', 'P1981324', 'P2038198', 'PA0599677', 'PA0575458', 'PA0598433', 'PA0599675', 'PA0583706', 'PA0599676', 'PA0608565', 'P2438454', 'PA0597677', 'P3261724', 'PA0568494', 'PA0602056', 'P3611536', 'PA0602328', 'PA0584246', 'PA0600314', 'PA0607911', 'PA0600315', 'PA0597323', 'P3598190', 'PA0591330', 'PA0612634', 'PA0600313', 'PA0607916', 'PA0611358', 'P3059303', 'Q00842595', 'PA0598218', 'PA0615052', 'P3415782', 'P3370777', 'PA0588676', 'PA0254148', 'PA0611392', 'P3116240', 'P3047530', 'P3145424', 'PA0604715', 'PA0609192', 'P3373431', 'P2786354', 'PA0571122', 'PA0597609', 'PA0589020', 'N2177544', 'P3292523', 'PA0562761', 'P3451050', 'PA0623436', 'PA0602059', 'P3430349', 'PA0622727', 'PA0632138', 'PA0595805', 'PA0622646', 'PA0622645', 'PA0595804', 'P3245765', 'PA0632089', 'PA0591230', 'PA0632131', 'PA0622002', 'PA0622694', 'PA0622644', 'PA0625415', 'PA0622688', 'PA0622726', 'PA0622725', 'P3341181', 'PA0592140', 'PA0593523', 'PA0604137', 'PA0600331', 'PA0585638', 'PA0607910', 'EM9190711', 'ER5002136', 'ER2343199', 'ER2338357', 'ER1885225', 'EQ4647582', 'ER5039936', 'EQ9007805', 'P2554223', 'PA0425791', 'PA0543627', 'P3574676', 'EQ8965316', 'ER3849099', 'ER5000701', 'EQ9009079', 'ER5010936', 'EQ8964307', 'ER1406279', 'ER3831799', 'ER1732783', 'EM8114023', 'ER1556772', 'ER266446', 'P3233065', 'PA0491359', 'P3083628', 'PA0535104', 'ER5011489', 'ER5011492', 'EQ8991384', 'PA0481622', 'PA0515197', 'PA0506116', 'P2902908', 'P3585391', 'EJ2448338', 'EQ0499393', 'EL8142810', 'P3348339', 'P3315791', 'P2779606', 'P3366815', 'P3340298', 'P3348078', 'P3338284', 'P3309402', 'P3304738', 'P2988873', 'P3612736', 'EQ9006635', 'EQ9006602', 'EQ9007885', 'EQ9006604', 'EN1165379', '360074101', 'ER5015212', 'P2611727', 'P2718662', 'P2479554', 'P3339702', 'P2726503', 'P2726578', 'P2757076', 'P2740047', 'P2724807', 'P2567752', 'P2724058', 'EJ7562017', 'A63375399', 'PA0472216', 'PA0467964', 'P2670781', 'PA0623364', 'PA0613712', 'P3600338', 'PA0474068', 'PA0443459', 'P3377970', 'P3382549', 'P3382548', 'PA0509407', 'PA0583111', 'P3131932', 'PA0455556', 'P2719089', 'Q00053966', 'PA0585625', 'PA0458763', 'P2775099', 'P3297961', 'P3370776', 'P3104147', 'P3415788', 'P3140957', 'P3126142', 'P3126195', 'P3046498', 'P3126144', 'P2773112', 'P2056368', 'PA0311154', 'P2780597', 'P2756786', 'PA0573066', 'PA0580901', 'PA0606724', 'P3423896', 'PA0589895', 'PA0579957', 'PA0589008', 'PA0583709', 'PA0508192', 'P3071952', 'PA0470080', 'P3068798', 'P3416824', 'P2775227', 'PA0526944', 'PA0567460', 'PA0554383', 'PA0556019', 'PA0579244', 'P2742861', 'P2709356', 'P2742199', 'P2470718', 'P2745878', 'P2758124', 'P3395579', 'PA0513831', 'P3466056', 'PA0613447', 'P2639626', 'PA0583245', 'P3060238', 'P3085239', 'P3382491', 'PA0474263', 'P3116654', 'P3583910', 'PA0567930', 'P2643352', 'P3138760', 'P2943520', 'P3242413', 'PA0613195', 'P3543342', 'P3416819', 'P3422907', 'P2756882', 'P2744623', 'P2740876', 'P2696343', 'P2798187', 'PA0445175', 'P1767213', 'PA0453050', 'P2391160', 'PA0582862', 'PA0504126', 'PA0466793', 'P2678073', 'P2283184', 'P3250014', 'P3114832', 'PA0372598', 'P3423795', 'PA0417922', 'P3134629', 'P3013217', 'PA0521274', 'PA0508843', 'P3449092', 'P2894520', 'PA0509396', 'P3095965', 'P3133478', 'P3115953', 'P3148960', 'P3114503', 'PA0479515', 'P3071498', 'P2377091', 'P2719159', 'P2773098', 'P607808', 'P2435185', 'P3373297', 'PA0301411', 'Q00476501', 'P34088779', 'P3398961', 'P2941387', 'PA0521733', 'P2757166', 'PA0611985', 'PA0598131', 'PA0611104', 'PA0571132', 'PA0509217', 'PA0602061', 'PA0612635', 'PA0607915', 'PA0607912', 'PA0597676', 'P3378087', 'PA0600307', 'PA0561174', 'PA0574342', 'PA0600320', 'P3349425', 'P3613460', 'P3345383', 'PA0613403', 'P3014517', 'PA0615913', 'PA0533874', 'P3103754', 'PA0539919', 'P2726012', 'PA0311335', 'P2975768', 'PA0613588', 'PA0612427', 'PA0620185', 'P3339285', 'P2841599', 'PA0616321'];
BEGIN
  SELECT id INTO v_bld_1 FROM public.buildings WHERE code ~* '(^|\D)1$' OR name ~* '(^|\D)1$' OR name ~* '^kham$' ORDER BY created_at LIMIT 1;
  SELECT id INTO v_bld_2 FROM public.buildings WHERE code ~* '(^|\D)2$' OR name ~* '(^|\D)2$' ORDER BY created_at LIMIT 1;
  SELECT id INTO v_bld_3 FROM public.buildings WHERE code ~* '(^|\D)3$' OR name ~* '(^|\D)3$' ORDER BY created_at LIMIT 1;

  IF v_bld_1 IS NULL THEN
    INSERT INTO public.buildings (code, name, total_floors, gender_policy) VALUES ('NHA 1', 'Nhà 1', 5, 'mixed') RETURNING id INTO v_bld_1;
  END IF;
  IF v_bld_2 IS NULL THEN
    INSERT INTO public.buildings (code, name, total_floors, gender_policy) VALUES ('NHA 2', 'Nhà 2', 5, 'mixed') RETURNING id INTO v_bld_2;
  END IF;
  IF v_bld_3 IS NULL THEN
    INSERT INTO public.buildings (code, name, total_floors, gender_policy) VALUES ('NHA 3', 'Nhà 3', 5, 'mixed') RETURNING id INTO v_bld_3;
  END IF;

  -- 1. Upgrade placeholder/typo student_codes in-place (preserves FK links)
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-018' AND LOWER(TRIM(full_name)) = LOWER('Sonenalee Bounnong'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0622739') THEN
    UPDATE public.members SET student_code = 'PA0622739' WHERE student_code = 'KTX-SAL-018';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-019' AND LOWER(TRIM(full_name)) = LOWER('Soudthichak Viphavanh'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0622740') THEN
    UPDATE public.members SET student_code = 'PA0622740' WHERE student_code = 'KTX-SAL-019';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-015' AND LOWER(TRIM(full_name)) = LOWER('Keopiman Lartouk'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0622730') THEN
    UPDATE public.members SET student_code = 'PA0622730' WHERE student_code = 'KTX-SAL-015';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-016' AND LOWER(TRIM(full_name)) = LOWER('Khanpaserd Phetsamai'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0622729') THEN
    UPDATE public.members SET student_code = 'PA0622729' WHERE student_code = 'KTX-SAL-016';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-020' AND LOWER(TRIM(full_name)) = LOWER('Souliya Mena'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0622728') THEN
    UPDATE public.members SET student_code = 'PA0622728' WHERE student_code = 'KTX-SAL-020';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-093' AND LOWER(TRIM(full_name)) = LOWER('Phimmavongsa Phonesy'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'P3430349') THEN
    UPDATE public.members SET student_code = 'P3430349' WHERE student_code = 'KTX-SAL-093';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-095' AND LOWER(TRIM(full_name)) = LOWER('Xaisomvang Lounny'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0622727') THEN
    UPDATE public.members SET student_code = 'PA0622727' WHERE student_code = 'KTX-SAL-095';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-096' AND LOWER(TRIM(full_name)) = LOWER('Xaysavanh Pavina'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0632138') THEN
    UPDATE public.members SET student_code = 'PA0632138' WHERE student_code = 'KTX-SAL-096';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-091' AND LOWER(TRIM(full_name)) = LOWER('Boudkhoun Chaipasong'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0595805') THEN
    UPDATE public.members SET student_code = 'PA0595805' WHERE student_code = 'KTX-SAL-091';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-094' AND LOWER(TRIM(full_name)) = LOWER('Vongsaly Vadsana'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0622646') THEN
    UPDATE public.members SET student_code = 'PA0622646' WHERE student_code = 'KTX-SAL-094';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-092' AND LOWER(TRIM(full_name)) = LOWER('Meunlad Sabaithip'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0622645') THEN
    UPDATE public.members SET student_code = 'PA0622645' WHERE student_code = 'KTX-SAL-092';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-100' AND LOWER(TRIM(full_name)) = LOWER('Senthavisouk Vinitsa'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0595804') THEN
    UPDATE public.members SET student_code = 'PA0595804' WHERE student_code = 'KTX-SAL-100';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-099' AND LOWER(TRIM(full_name)) = LOWER('Phongsavath Khongtavan'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'P3245765') THEN
    UPDATE public.members SET student_code = 'P3245765' WHERE student_code = 'KTX-SAL-099';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-101' AND LOWER(TRIM(full_name)) = LOWER('Sivilay Thipdouangchai'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0632089') THEN
    UPDATE public.members SET student_code = 'PA0632089' WHERE student_code = 'KTX-SAL-101';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-097' AND LOWER(TRIM(full_name)) = LOWER('Donetavan Chansamoud'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0591230') THEN
    UPDATE public.members SET student_code = 'PA0591230' WHERE student_code = 'KTX-SAL-097';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-102' AND LOWER(TRIM(full_name)) = LOWER('Vongnady Palina'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0632131') THEN
    UPDATE public.members SET student_code = 'PA0632131' WHERE student_code = 'KTX-SAL-102';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-098' AND LOWER(TRIM(full_name)) = LOWER('Phommasounthone Thipmany'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0622002') THEN
    UPDATE public.members SET student_code = 'PA0622002' WHERE student_code = 'KTX-SAL-098';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-104' AND LOWER(TRIM(full_name)) = LOWER('Pangvilay Phonemina'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0622694') THEN
    UPDATE public.members SET student_code = 'PA0622694' WHERE student_code = 'KTX-SAL-104';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-106' AND LOWER(TRIM(full_name)) = LOWER('Saengchanthavong Mekkhala'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0622644') THEN
    UPDATE public.members SET student_code = 'PA0622644' WHERE student_code = 'KTX-SAL-106';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-103' AND LOWER(TRIM(full_name)) = LOWER('Khamsopha Saovalak'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0625415') THEN
    UPDATE public.members SET student_code = 'PA0625415' WHERE student_code = 'KTX-SAL-103';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-105' AND LOWER(TRIM(full_name)) = LOWER('Ratthahao Kitsana'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0622688') THEN
    UPDATE public.members SET student_code = 'PA0622688' WHERE student_code = 'KTX-SAL-105';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-109' AND LOWER(TRIM(full_name)) = LOWER('Phothilak Chanthaphone'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0622726') THEN
    UPDATE public.members SET student_code = 'PA0622726' WHERE student_code = 'KTX-SAL-109';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-108' AND LOWER(TRIM(full_name)) = LOWER('Phimphisan Phoukeo'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0622725') THEN
    UPDATE public.members SET student_code = 'PA0622725' WHERE student_code = 'KTX-SAL-108';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-110' AND LOWER(TRIM(full_name)) = LOWER('Vongchomsy Kalouna'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'P3341181') THEN
    UPDATE public.members SET student_code = 'P3341181' WHERE student_code = 'KTX-SAL-110';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-107' AND LOWER(TRIM(full_name)) = LOWER('Latsamivong Viet'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0592140') THEN
    UPDATE public.members SET student_code = 'PA0592140' WHERE student_code = 'KTX-SAL-107';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'KTX-SAL-111' AND LOWER(TRIM(full_name)) = LOWER('Singsavath Soukied'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0593523') THEN
    UPDATE public.members SET student_code = 'PA0593523' WHERE student_code = 'KTX-SAL-111';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0585625' AND LOWER(TRIM(full_name)) = LOWER('Chanthavongsa Phoutsady'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0575458') THEN
    UPDATE public.members SET student_code = 'PA0575458' WHERE student_code = 'PA0585625';
  END IF;
  IF EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA057066' AND LOWER(TRIM(full_name)) = LOWER('Bounyadet Alisa'))
     AND NOT EXISTS (SELECT 1 FROM public.members WHERE student_code = 'PA0573066') THEN
    UPDATE public.members SET student_code = 'PA0573066' WHERE student_code = 'PA057066';
  END IF;

  -- 2. Ensure every target room exists and has enough capacity
  FOR rec IN
    SELECT * FROM (VALUES
      (1, '100', 1, 4, 6, 2500000),
      (1, '103', 1, 6, 6, 2500000),
      (1, '104', 1, 2, 6, 2500000),
      (1, '105', 1, 1, 6, 2500000),
      (1, '106', 1, 3, 6, 2500000),
      (1, '108', 1, 5, 6, 2500000),
      (1, '109', 1, 5, 6, 2500000),
      (1, '110', 1, 6, 6, 2500000),
      (1, '201', 2, 3, 6, 2500000),
      (1, '202', 2, 4, 6, 2500000),
      (1, '203', 2, 4, 6, 2500000),
      (1, '204', 2, 3, 6, 2500000),
      (1, '210', 2, 1, 6, 2500000),
      (2, '104', 1, 6, 6, 2500000),
      (2, '105', 1, 6, 6, 2500000),
      (2, '111', 1, 6, 6, 2500000),
      (2, '112', 1, 6, 6, 2500000),
      (2, '113', 1, 6, 6, 2500000),
      (2, '114', 1, 6, 6, 2500000),
      (2, '211', 2, 6, 6, 2500000),
      (2, '212', 2, 6, 6, 2500000),
      (2, '213', 2, 6, 6, 2500000),
      (2, '214', 2, 6, 6, 2500000),
      (2, '311', 3, 6, 6, 2500000),
      (2, '312', 3, 6, 6, 2500000),
      (2, '313', 3, 5, 6, 2500000),
      (2, '314', 3, 6, 6, 2500000),
      (2, '411', 4, 6, 6, 3000000),
      (2, '412', 4, 5, 6, 3000000),
      (2, '413', 4, 6, 6, 3000000),
      (2, '414', 4, 6, 6, 3000000),
      (2, '511', 5, 3, 6, 3000000),
      (2, '512', 5, 6, 6, 3000000),
      (2, '514', 5, 4, 6, 3000000),
      (3, '101', 1, 4, 6, 2500000),
      (3, '102', 1, 4, 6, 2500000),
      (3, '103', 1, 4, 6, 2500000),
      (3, '104', 1, 3, 6, 2500000),
      (3, '105', 1, 4, 6, 2500000),
      (3, '106', 1, 4, 6, 2500000),
      (3, '107', 1, 4, 6, 2500000),
      (3, '108', 1, 4, 6, 2500000),
      (3, '109', 1, 4, 6, 2500000),
      (3, '110', 1, 3, 6, 2500000),
      (3, '201', 2, 2, 6, 2500000),
      (3, '202', 2, 4, 6, 2500000),
      (3, '203', 2, 4, 6, 2500000),
      (3, '204', 2, 4, 6, 2500000),
      (3, '205', 2, 3, 6, 2500000),
      (3, '206', 2, 4, 6, 2500000),
      (3, '207', 2, 4, 6, 2500000),
      (3, '208', 2, 4, 6, 2500000),
      (3, '209', 2, 2, 6, 2500000),
      (3, '301', 3, 6, 6, 2500000),
      (3, '302', 3, 6, 6, 2500000),
      (3, '303', 3, 6, 6, 2500000),
      (3, '304', 3, 6, 6, 2500000),
      (3, '305', 3, 6, 6, 2500000),
      (3, '306', 3, 6, 6, 2500000),
      (3, '307', 3, 6, 6, 2500000),
      (3, '308', 3, 5, 6, 2500000),
      (3, '309', 3, 6, 6, 2500000),
      (3, '310', 3, 6, 6, 2500000),
      (3, '401', 4, 5, 6, 3000000),
      (3, '402', 4, 4, 6, 3000000),
      (3, '403', 4, 4, 6, 3000000),
      (3, '404', 4, 1, 6, 3000000),
      (3, '405', 4, 4, 6, 3000000),
      (3, '406', 4, 6, 6, 3000000),
      (3, '407', 4, 6, 6, 3000000),
      (3, '408', 4, 6, 6, 3000000),
      (3, '409', 4, 5, 6, 3000000),
      (3, '410', 4, 6, 6, 3000000),
      (3, '501', 5, 5, 6, 3000000),
      (3, '502', 5, 6, 6, 3000000),
      (3, '503', 5, 5, 6, 3000000),
      (3, '504', 5, 6, 6, 3000000),
      (3, '505', 5, 5, 6, 3000000),
      (3, '506', 5, 6, 6, 3000000),
      (3, '507', 5, 7, 7, 3000000),
      (3, '508', 5, 6, 6, 3000000),
      (3, '509', 5, 5, 6, 3000000),
      (3, '510', 5, 6, 6, 3000000)
    ) AS rm(b_num, r_num, floor_num, cnt, req_cap, fee)
  LOOP
    v_bld_id := CASE rec.b_num WHEN 1 THEN v_bld_1 WHEN 2 THEN v_bld_2 ELSE v_bld_3 END;
    SELECT id INTO v_room_id FROM public.rooms
      WHERE building_id = v_bld_id AND (room_number = rec.r_num OR room_number ~ ('(^|\D)' || rec.r_num || '$')) LIMIT 1;
    IF v_room_id IS NULL THEN
      INSERT INTO public.rooms (building_id, room_number, floor, capacity, monthly_fee, status)
      VALUES (v_bld_id, 'NHÀ ' || rec.r_num, rec.floor_num, rec.req_cap, rec.fee, 'available')
      ON CONFLICT (building_id, room_number) DO UPDATE SET
        capacity = GREATEST(public.rooms.capacity, rec.req_cap),
        status = CASE WHEN public.rooms.status = 'maintenance' THEN 'available' ELSE public.rooms.status END;
    ELSE
      SELECT COUNT(*) INTO v_other_occ FROM public.members
        WHERE room_id = v_room_id AND status IN ('active', 'on_leave') AND NOT (student_code = ANY(v_imported_codes));
      UPDATE public.rooms SET
        capacity = GREATEST(capacity, v_other_occ + rec.cnt, rec.req_cap),
        status = CASE WHEN status = 'maintenance' THEN 'available' ELSE status END
      WHERE id = v_room_id;
    END IF;
  END LOOP;

  -- 2b. Temporarily raise room capacity to prevent mid-swap trigger errors (trg_members_room_sync)
  UPDATE public.rooms SET capacity = GREATEST(capacity, 50),
    status = CASE WHEN status = 'maintenance' THEN 'maintenance' ELSE 'available' END
    WHERE building_id IN (v_bld_1, v_bld_2, v_bld_3);

  -- 3. Upsert all 398 verified students (checked or handwritten room/N1-N3)
  FOR rec IN
    SELECT * FROM (VALUES
      ('P3448483', 'Hilioth Sonedet', 'male', 'Lào', '', 1, '100', DATE '2026-10-20', 'วันเกิด: 27-10-2008 | Học lại tiếng Việt | Tự túc'),
      ('P3108807', 'Kommameuang Sataykhob', 'male', 'Lào', '', 1, '100', DATE '2026-10-20', 'วันเกิด: 03-09-2006 | Học lại tiếng Việt | Tự túc'),
      ('P3044109', 'Phathepsavath Souksavanh', 'male', 'Lào', '', 1, '100', DATE '2026-10-20', 'วันเกิด: 14-08-2006 | Chính quy'),
      ('P3384609', 'Phommachanh Khanphavanh', 'male', 'Lào', '', 1, '100', DATE '2026-10-20', 'วันเกิด: 03-04-2007 | Chính quy'),
      ('PA0620647', 'Xayyalith Sitthisone', 'male', 'Lào', '', 3, '402', DATE '2026-10-20', 'วันเกิด: 22-04-1990 | Dự bị tiếng Việt | Học bổng TP'),
      ('PA0623461', 'Chanthavongsak Sengvongphet', 'male', 'Lào', '', 3, '402', DATE '2026-10-20', 'วันเกิด: 15-07-1982 | Dự bị tiếng Việt | Học bổng TP'),
      ('PA0601012', 'Thammavongsak Seng Aloun', 'male', 'Lào', '', 3, '403', DATE '2026-10-20', 'วันเกิด: 25-11-2007 | HB Đắk Lắk'),
      ('P3609034', 'Boutdavong Chetsada', 'male', 'Lào', '', 3, '403', DATE '2026-10-20', 'วันเกิด: 15-8-2004 | HB Đắk Lắk'),
      ('PA0530322', 'Viengkeo Chanphasouk', 'female', 'Lào', 'Attapeu', 1, '103', DATE '2026-10-20', 'วันเกิด: 22-09-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt | Học bổng TP'),
      ('PA0571115', 'Phimmasan Phettaphone', 'female', 'Lào', 'Attapeu', 1, '103', DATE '2026-10-20', 'วันเกิด: 25-12-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt | Học bổng TP'),
      ('P2881373', 'Phommavong Noun', 'female', 'Lào', 'Attapeu', 2, '211', DATE '2026-10-20', 'วันเกิด: 16-03-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt | Học bổng TP'),
      ('P3523503', 'Xaysettha Sanuang', 'female', 'Lào', 'Attapeu', 1, '103', DATE '2026-10-20', 'วันเกิด: 15-03-2007 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt | Học bổng TP'),
      ('PA0554468', 'Vanchanthy Fondy', 'female', 'Lào', 'Attapeu', 1, '103', DATE '2026-10-20', 'วันเกิด: 21-07-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt | Học bổng TP'),
      ('PA0592397', 'Khodyotha Chanthana', 'female', 'Lào', 'Attapeu', 1, '103', DATE '2026-10-20', 'วันเกิด: 02-02-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt | Học bổng TP'),
      ('PA0598097', 'Sinsouno Densavanh', 'male', 'Lào', 'Sekong', 1, '104', DATE '2026-11-10', 'วันเกิด: 27-09-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0533684', 'Boutthi Naraphat', 'male', 'Lào', 'Sekong', 1, '104', DATE '2026-11-10', 'วันเกิด: 07-10-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt | Con Bí thư'),
      ('PA0578207', 'VILAVONG KETSANA', 'female', 'Lào', '', 1, '106', DATE '2026-10-20', 'วันเกิด: 10-10-2008 | Dự bị tiếng Việt | HB Đắk Lắk'),
      ('PA0573152', 'SONESENSAK DOKMEUY', 'female', 'Lào', '', 1, '106', DATE '2026-10-20', 'วันเกิด: 07-10-2008 | Dự bị tiếng Việt | HB Đắk Lắk'),
      ('PA0622689', 'INTHAPASERD DONLY', 'female', 'Lào', '', 1, '106', DATE '2026-10-20', 'วันเกิด: 08-3-2005 | Dự bị tiếng Việt | HB Đắk Lắk'),
      ('PA0622739', 'Sonenalee Bounnong', 'female', 'Lào', 'Salavan', 1, '108', DATE '2026-11-13', 'วันเกิด: 28-01-1985 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0622740', 'Soudthichak Viphavanh', 'female', 'Lào', 'Salavan', 1, '108', DATE '2026-11-13', 'วันเกิด: 21-09-1988 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0622730', 'Keopiman Lartouk', 'female', 'Lào', 'Salavan', 1, '108', DATE '2026-11-13', 'วันเกิด: 25-01-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0622729', 'Khanpaserd Phetsamai', 'female', 'Lào', 'Salavan', 1, '108', DATE '2026-11-13', 'วันเกิด: 22-03-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0622728', 'Souliya Mena', 'female', 'Lào', 'Salavan', 1, '108', DATE '2026-11-13', 'วันเกิด: 17-11-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('P3435615', 'Anon Hong', 'female', 'Lào', '', 1, '109', DATE '2026-10-20', 'วันเกิด: 14-11-1991 | Chính quy'),
      ('P3435616', 'Sivixai Bounthala', 'female', 'Lào', '', 1, '109', DATE '2026-10-20', 'วันเกิด: 06-01-1988 | Chính quy'),
      ('P3029936', 'Khanthala Chanthamat', 'female', 'Lào', '', 1, '109', DATE '2026-10-20', 'วันเกิด: 02-04-1988 | Chính quy'),
      ('P3034867', 'Si Amone Keosaly', 'female', 'Lào', '', 1, '109', DATE '2026-10-20', 'วันเกิด: 22-05-1985 | Chính quy'),
      ('PA0219499', 'Chanthadala Naly', 'female', 'Lào', '', 1, '109', DATE '2026-10-20', 'วันเกิด: 10-12-1985 | Chính quy'),
      ('P3451821', 'Kongsouk Souksavanh', 'female', 'Lào', '', 1, '110', DATE '2026-10-20', 'วันเกิด: 16-10-1995 | Chính quy'),
      ('P3453888', 'Nakhonexay Aenoy', 'female', 'Lào', '', 1, '110', DATE '2026-10-20', 'วันเกิด: 09-12-1990 | Chính quy'),
      ('P3457795', 'Lounlivongsa Sayfon', 'female', 'Lào', '', 1, '110', DATE '2026-10-20', 'วันเกิด: 13-02-1993 | Chính quy'),
      ('P2757317', 'Soulinhakane Xaxy', 'female', 'Lào', '', 1, '110', DATE '2026-10-20', 'วันเกิด: 20-05-1991 | Chính quy'),
      ('PA0293159', 'Phimmasenh Thanongsith', 'female', 'Lào', '', 1, '110', DATE '2026-10-20', 'วันเกิด: 28-11-1990 | Chính quy'),
      ('P3453558', 'Salakham Khanty', 'female', 'Lào', '', 1, '110', DATE '2026-10-20', 'วันเกิด: 01-04-1989 | Chính quy'),
      ('760600242', 'Antipova Elizaveta', 'female', 'Nga', '', 1, '201', DATE '2026-10-20', 'วันเกิด: 15-06-2006 | Dự bị tiếng Việt | Hiệp định'),
      ('675874382', 'Khliupina Nataliia', 'female', 'Nga', '', 1, '201', DATE '2026-10-20', 'วันเกิด: 18-07-2006 | Dự bị tiếng Việt | Hiệp định'),
      ('778602791', 'Kholodova Aleksandra', 'female', 'Nga', '', 1, '201', DATE '2026-10-20', 'วันเกิด: 23-06-2006 | Dự bị tiếng Việt | Hiệp định'),
      ('764610998', 'Kasianova Anfisa', 'female', 'Nga', '', 1, '202', DATE '2026-10-20', 'วันเกิด: 20-06-2006 | Dự bị tiếng Việt | Hiệp định'),
      ('665092562', 'Antipova Elizaveta', 'female', 'Nga', '', 1, '202', DATE '2026-10-20', 'วันเกิด: 31-03-2006 | Dự bị tiếng Việt | Hiệp định'),
      ('668351029', 'Denisova Mariia', 'female', 'Nga', '', 1, '202', DATE '2026-10-20', 'วันเกิด: 19-10-2005 | Dự bị tiếng Việt | Hiệp định'),
      ('776184581', 'Volkova Ekaterina', 'female', 'Nga', '', 1, '202', DATE '2026-10-20', 'วันเกิด: 11-05-2000 | Dự bị tiếng Việt | Hiệp định'),
      ('769935613', 'Skodtaeva Fatima', 'female', 'Nga', '', 1, '203', DATE '2026-10-20', 'วันเกิด: 29-11-2005 | Dự bị tiếng Việt | Hiệp định'),
      ('666215492', 'Lomshankina Polina', 'female', 'Nga', '', 1, '203', DATE '2026-10-20', 'วันเกิด: 16-12-2004 | Dự bị tiếng Việt | Hiệp định'),
      ('779154434', 'Taskaeva Anastasiia', 'female', 'Nga', '', 1, '203', DATE '2026-10-20', 'วันเกิด: 17-11-2004 | Dự bị tiếng Việt | Hiệp định'),
      ('762788567', 'Chernysheva Alena', 'female', 'Nga', '', 1, '203', DATE '2026-10-20', 'วันเกิด: 14-03-2005 | Dự bị tiếng Việt | Hiệp định'),
      ('ES4824035', 'Zuang, Yongpo', 'male', 'Trung Quốc', '', 1, '204', DATE '2026-10-20', 'วันเกิด: 05-10-1985 | Dự bị tiếng Việt | Tự túc'),
      ('ML160824', 'Arkar Oak Soe', 'male', 'Myanmar', '', 1, '204', DATE '2026-10-20', 'วันเกิด: 23-05-2004 | Dự bị tiếng Việt | Tự túc'),
      ('W1154229', 'Subhkaran Singh', 'male', 'Ấn Độ', '', 1, '204', DATE '2026-10-20', 'วันเกิด: 30-12-1992 | Dự bị tiếng Việt | Tự túc'),
      ('770037462', 'Urusov Rostislav', 'male', 'Nga', '', 1, '210', DATE '2026-10-20', 'วันเกิด: 06-11-2008 | Dự bị tiếng Việt | Tự túc'),
      ('P2941453', 'Souvannasan Nivone', 'female', 'Lào', 'Savannakhet', 2, '104', DATE '2026-10-20', 'วันเกิด: 11-07-1992 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0538663', 'Keopaseuth Phetphachan', 'female', 'Lào', 'Savannakhet', 2, '104', DATE '2026-10-20', 'วันเกิด: 15-10-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0548946', 'Thavongsy Inpanh', 'female', 'Lào', 'Savannakhet', 2, '104', DATE '2026-10-20', 'วันเกิด: 07-04-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P3227824', 'Lounthavong Piyathida', 'female', 'Lào', 'Savannakhet', 2, '104', DATE '2026-10-20', 'วันเกิด: 01-01-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0563991', 'Latsabandith Naphalai', 'female', 'Lào', 'Savannakhet', 2, '104', DATE '2026-10-20', 'วันเกิด: 11-01-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0567698', 'Tanlamany Soukvaly', 'female', 'Lào', 'Savannakhet', 2, '104', DATE '2026-10-20', 'วันเกิด: 31-07-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P2866401', 'Xayavong Thidasavanh', 'female', 'Lào', 'Savannakhet', 2, '105', DATE '2026-10-20', 'วันเกิด: 16-01-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0590959', 'Xayalath Alisa', 'female', 'Lào', 'Savannakhet', 2, '105', DATE '2026-10-20', 'วันเกิด: 19-07-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P2837071', 'Hemmabouth Nambia', 'female', 'Lào', 'Savannakhet', 2, '105', DATE '2026-10-20', 'วันเกิด: 03-12-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0543975', 'Khamnouanvichit Souksamone', 'female', 'Lào', 'Savannakhet', 2, '105', DATE '2026-10-20', 'วันเกิด: 22-08-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0601324', 'Nanthavongsa Souksavanh', 'female', 'Lào', 'Savannakhet', 2, '105', DATE '2026-10-20', 'วันเกิด: 02-11-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0601322', 'Chittamany Davone', 'female', 'Lào', 'Savannakhet', 2, '105', DATE '2026-10-20', 'วันเกิด: 08-09-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P2602205', 'Heuangvongsa Suthat', 'female', 'Lào', '', 2, '111', DATE '2026-10-20', 'วันเกิด: 02-04-2005 | Chính quy'),
      ('PA0436342', 'Heuangvongsa Phitsamay', 'female', 'Lào', '', 2, '111', DATE '2026-10-20', 'วันเกิด: 14-11-2005 | Chính quy'),
      ('PA0379739', 'Saythongin Somphone', 'female', 'Lào', '', 2, '111', DATE '2026-10-20', 'วันเกิด: 10-12-2004 | Chính quy'),
      ('P3140878', 'Malichansy Palinya', 'female', 'Lào', '', 2, '111', DATE '2026-10-20', 'วันเกิด: 07-07-2006 | Chính quy'),
      ('P2756759', 'Keomany Chansamone', 'female', 'Lào', '', 2, '111', DATE '2026-10-20', 'วันเกิด: 20-06-2005 | Chính quy'),
      ('PA0505145', 'Rasasombath Santisouk', 'female', 'Lào', '', 2, '111', DATE '2026-10-20', 'วันเกิด: 13-04-2007 | Chính quy'),
      ('P3124229', 'Viengkeo Daophachan', 'female', 'Lào', '', 2, '112', DATE '2026-10-20', 'วันเกิด: 20-05-2006 | Chính quy'),
      ('PA0506579', 'Thykhammy Souphaxay', 'female', 'Lào', '', 2, '112', DATE '2026-10-20', 'วันเกิด: 01-06-2006 | Chính quy'),
      ('P3054173', 'Vinnavong Phouthong', 'female', 'Lào', '', 2, '112', DATE '2026-10-20', 'วันเกิด: 24-06-2007 | Chính quy'),
      ('P2903852', 'Xaynoy Saythavy', 'female', 'Lào', '', 2, '112', DATE '2026-10-20', 'วันเกิด: 09-04-2001 | Chính quy'),
      ('P3346754', 'Phommakong Angkham', 'female', 'Lào', '', 2, '112', DATE '2026-10-20', 'วันเกิด: 26-04-2007 | Học lại tiếng Việt | Tự túc'),
      ('P3032568', 'Phommakong Sermsouk', 'female', 'Lào', '', 2, '112', DATE '2026-10-20', 'วันเกิด: 14-08-2004 | Chính quy'),
      ('P3395496', 'Soudtavong Kaina', 'female', 'Lào', '', 2, '113', DATE '2026-10-20', 'วันเกิด: 28-10-2007 | Chính quy'),
      ('P3067889', 'Phasaveng Inthavong', 'female', 'Lào', '', 2, '113', DATE '2026-10-20', 'วันเกิด: 24-12-2006 | Chính quy'),
      ('P3039340', 'Chommanivong Xaylavanh', 'female', 'Lào', '', 2, '113', DATE '2026-10-20', 'วันเกิด: 29-08-2006 | Chính quy'),
      ('PA0432112', 'Vannati Phoutthasath', 'female', 'Lào', '', 2, '113', DATE '2026-10-20', 'วันเกิด: 11-01-2006 | Chính quy'),
      ('P3126993', 'Touyyaseng Kaythong', 'female', 'Lào', '', 2, '113', DATE '2026-10-20', 'วันเกิด: 17-03-2007 | Chính quy'),
      ('P3132175', 'Manikhot Santisouk', 'female', 'Lào', '', 2, '113', DATE '2026-10-20', 'วันเกิด: 13-06-2007 | Chính quy'),
      ('PA0603264', 'Singeunmanh Toula', 'male', 'Lào', '', 2, '114', DATE '2026-10-20', 'วันเกิด: 18-09-1992 | Chính quy'),
      ('P3398581', 'Laviphanh Hong', 'male', 'Lào', '', 2, '114', DATE '2026-10-20', 'วันเกิด: 06-02-1983 | Chính quy'),
      ('P2070503', 'Syngernmanh Khamphamay', 'male', 'Lào', '', 2, '114', DATE '2026-10-20', 'วันเกิด: 06-01-1986 | Chính quy'),
      ('PA0508789', 'Soudthichack Sivad', 'male', 'Lào', '', 2, '114', DATE '2026-10-20', 'วันเกิด: 13-04-1984 | Chính quy'),
      ('PA0623458', 'Sihachak Bounleua', 'male', 'Lào', 'Attapeu', 2, '114', DATE '2026-10-20', 'วันเกิด: 05-11-1987 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0584959', 'Chanthaluexay Khaimoukda', 'female', 'Lào', 'Attapeu', 2, '211', DATE '2026-10-20', 'วันเกิด: 13-03-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0585699', 'Fongsamout Melisa', 'female', 'Lào', 'Attapeu', 2, '211', DATE '2026-10-20', 'วันเกิด: 20-04-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0615564', 'Khampasong Oykhouanh', 'female', 'Lào', 'Attapeu', 2, '211', DATE '2026-10-20', 'วันเกิด: 05-11-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0589807', 'Phathepsavath Mouksavanh', 'female', 'Lào', 'Attapeu', 2, '211', DATE '2026-10-20', 'วันเกิด: 12-04-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0582718', 'Phommavong Pancake', 'female', 'Lào', 'Attapeu', 1, '103', DATE '2026-10-20', 'วันเกิด: 16-09-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0616333', 'Chanthamath Oumkham', 'female', 'Lào', 'Attapeu', 2, '211', DATE '2026-10-20', 'วันเกิด: 15-12-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0601964', 'Samanochak Khanphasone', 'female', 'Lào', 'Attapeu', 2, '212', DATE '2026-10-20', 'วันเกิด: 28-07-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P1981324', 'Budpharongi Phanatda', 'female', 'Lào', 'Sekong', 2, '212', DATE '2026-11-10', 'วันเกิด: 22-06-1986 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('P2038198', 'Phommalailoun Sichan', 'female', 'Lào', 'Sekong', 2, '212', DATE '2026-11-10', 'วันเกิด: 12-01-1993 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0599677', 'Sonechalern Phonephana', 'female', 'Lào', 'Sekong', 2, '212', DATE '2026-11-10', 'วันเกิด: 14-07-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0575458', 'Chanthavongsa Phoutsady', 'female', 'Lào', 'Sekong', 2, '212', DATE '2026-11-10', 'วันเกิด: 17-06-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0598433', 'Valingsa Nouky', 'female', 'Lào', 'Sekong', 2, '212', DATE '2026-11-10', 'วันเกิด: 07-03-2006 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0599675', 'Vilaivong Soukkham', 'female', 'Lào', 'Sekong', 2, '213', DATE '2026-11-10', 'วันเกิด: 13-04-2007 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0583706', 'Senthavisouk Sompasong', 'female', 'Lào', 'Sekong', 2, '213', DATE '2026-11-10', 'วันเกิด: 25-09-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0599676', 'Sommixai Nekkham', 'female', 'Lào', 'Sekong', 2, '213', DATE '2026-11-10', 'วันเกิด: 07-11-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0608565', 'Thathilast Thepphachan', 'female', 'Lào', 'Sekong', 2, '213', DATE '2026-11-10', 'วันเกิด: 01-06-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('P2438454', 'Vannouvong Phetninda', 'female', 'Lào', 'Sekong', 2, '213', DATE '2026-11-10', 'วันเกิด: 23-12-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0597677', 'Chanpadid Nok Aieng', 'female', 'Lào', 'Sekong', 2, '214', DATE '2026-11-10', 'วันเกิด: 08-08-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('P3261724', 'Boutdavieng Khanmany', 'female', 'Lào', 'Sekong', 2, '214', DATE '2026-11-10', 'วันเกิด: 17-11-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0568494', 'Phengsengsay Namphet', 'female', 'Lào', 'Sekong', 2, '214', DATE '2026-11-10', 'วันเกิด: 05-06-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0602056', 'Luangphakdy Thipphavan', 'female', 'Lào', 'Sekong', 2, '312', DATE '2026-11-10', 'วันเกิด: 28-12-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('P3611536', 'Kukeo Kanya', 'female', 'Lào', 'Sekong', 2, '213', DATE '2026-11-10', 'วันเกิด: 08-08-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0602328', 'Sengsulivong Auksone', 'female', 'Lào', 'Sekong', 2, '214', DATE '2026-11-10', 'วันเกิด: 05-01-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0584246', 'Sinsouno Namfon', 'female', 'Lào', 'Sekong', 2, '214', DATE '2026-11-10', 'วันเกิด: 31-07-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0600314', 'Keobuaphoun Saiyfon', 'female', 'Lào', 'Sekong', 2, '311', DATE '2026-11-10', 'วันเกิด: 28-05-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0607911', 'Thinlamam Pouna', 'female', 'Lào', 'Sekong', 2, '311', DATE '2026-11-10', 'วันเกิด: 24-12-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0600315', 'Xaiyaman Silita', 'female', 'Lào', 'Sekong', 2, '311', DATE '2026-11-10', 'วันเกิด: 26-03-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0597323', 'Keoduangdy Phetsamone', 'female', 'Lào', 'Sekong', 2, '311', DATE '2026-11-10', 'วันเกิด: 05-11-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('P3598190', 'Bounheuangsak Linda', 'female', 'Lào', 'Sekong', 2, '311', DATE '2026-11-10', 'วันเกิด: 15-07-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0591330', 'Chanphanaxay Aoudda', 'female', 'Lào', 'Sekong', 2, '311', DATE '2026-11-10', 'วันเกิด: 27-08-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0612634', 'Bounthasone Mayly', 'female', 'Lào', 'Sekong', 2, '312', DATE '2026-11-10', 'วันเกิด: 07-12-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0600313', 'Thammavong Manisakhone', 'female', 'Lào', 'Sekong', 2, '214', DATE '2026-11-10', 'วันเกิด: 18-08-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0607916', 'Inthilath Sinnapha', 'female', 'Lào', 'Sekong', 2, '312', DATE '2026-11-10', 'วันเกิด: 31-10-2007 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0611358', 'Keomanilai Vanpheng', 'female', 'Lào', 'Sekong', 2, '312', DATE '2026-11-10', 'วันเกิด: 24-12-2007 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('P3059303', 'Xaiyavong Noungning', 'female', 'Lào', 'Sekong', 2, '312', DATE '2026-11-10', 'วันเกิด: 07-08-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('Q00842595', 'Nguyễn Mai Hoàng Yến', 'female', 'Việt Nam', 'Sekong', 2, '312', DATE '2026-11-10', 'วันเกิด: 09-12-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0598218', 'Inthilath Chinda', 'female', 'Lào', 'Sekong', 2, '313', DATE '2026-11-10', 'วันเกิด: 29-12-2007 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt | Tự túc'),
      ('PA0615052', 'Khotyotha Khanvay', 'female', 'Lào', 'Attapeu', 2, '313', DATE '2026-10-20', 'วันเกิด: 02-10-1998 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P3415782', 'Saengjaijalern Poupay', 'female', 'Lào', '', 2, '313', DATE '2026-10-20', 'วันเกิด: 07-06-2007 | Học lại tiếng Việt | Tự túc'),
      ('P3370777', 'Siphachanh Thidalat', 'female', 'Lào', '', 2, '313', DATE '2026-10-20', 'วันเกิด: 12-09-2008 | Học lại tiếng Việt | Tự túc'),
      ('PA0588676', 'Paphatsalang Lathdavan', 'female', 'Lào', 'Champasack', 2, '313', DATE '2026-10-20', 'วันเกิด: 02-04-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0254148', 'Chalernphon Jackky', 'male', 'Lào', 'Attapeu', 2, '314', DATE '2026-10-20', 'วันเกิด: 23-05-1998 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0611392', 'Chanthavong Mackhiw', 'male', 'Lào', 'Attapeu', 2, '314', DATE '2026-10-20', 'วันเกิด: 02-04-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P3116240', 'Khamphakdy Sengsuvanh', 'male', 'Lào', 'Attapeu', 2, '314', DATE '2026-10-20', 'วันเกิด: 03-11-1994 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P3047530', 'Chanthasack Khamyou', 'male', 'Lào', 'Attapeu', 2, '314', DATE '2026-10-20', 'วันเกิด: 25-08-2005 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P3145424', 'Phimmasan Phetthavong', 'male', 'Lào', 'Attapeu', 2, '314', DATE '2026-10-20', 'วันเกิด: 06-06-1990 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0604715', 'Xayyalouang Em', 'male', 'Lào', 'Attapeu', 2, '314', DATE '2026-10-20', 'วันเกิด: 03-11-2007 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0609192', 'Koneveha Somphone', 'male', 'Lào', 'Attapeu', 2, '411', DATE '2026-10-20', 'วันเกิด: 09-04-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P3373431', 'Kanyavong Xaiyadeth', 'male', 'Lào', 'Attapeu', 2, '411', DATE '2026-10-20', 'วันเกิด: 19-07-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P2786354', 'Sisanon Soukpasert', 'male', 'Lào', 'Attapeu', 2, '411', DATE '2026-10-20', 'วันเกิด: 06-03-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0571122', 'Xaysavang Bounsouan', 'male', 'Lào', 'Attapeu', 2, '411', DATE '2026-10-20', 'วันเกิด: 03-10-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0597609', 'Thammavong Santixay', 'male', 'Lào', 'Attapeu', 2, '411', DATE '2026-10-20', 'วันเกิด: 04-02-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0589020', 'Luangking Thavixai', 'male', 'Lào', 'Attapeu', 2, '411', DATE '2026-10-20', 'วันเกิด: 06-10-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('N2177544', 'Giang Chôn Ny', 'male', 'Việt Nam', 'Attapeu', 2, '412', DATE '2026-10-20', 'วันเกิด: 28-12-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt | Người VN ở Lào'),
      ('P3292523', 'Sisavatdy Thavone', 'male', 'Lào', 'Champasack', 2, '412', DATE '2026-10-20', 'วันเกิด: 10-09-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0562761', 'Kongmany Hatmixay', 'male', 'Lào', 'Champasack', 3, '510', DATE '2026-10-20', 'วันเกิด: 30-10-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P3451050', 'Inthasombad Sanasai', 'male', 'Lào', 'Champasack', 3, '507', DATE '2026-10-20', 'วันเกิด: 15-11-2006 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0623436', 'Hormmala Phetsamai', 'male', 'Lào', '', 2, '412', DATE '2026-10-20', 'วันเกิด: 17-06-2008 | Dự bị tiếng Việt'),
      ('PA0602059', 'Sounixay Vilaphan', 'male', 'Lào', 'Sekong', 3, '507', DATE '2026-11-10', 'วันเกิด: 22-12-2008 | วันกลับ: 20/10/2027 | Học lại tiếng Việt | Tự túc'),
      ('P3430349', 'Phimmavongsa Phonesy', 'female', 'Lào', 'Salavan', 2, '413', DATE '2026-11-13', 'วันเกิด: 09-03-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0622727', 'Xaisomvang Lounny', 'female', 'Lào', 'Salavan', 2, '413', DATE '2026-11-13', 'วันเกิด: 28-11-2007 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0632138', 'Xaysavanh Pavina', 'female', 'Lào', 'Salavan', 2, '413', DATE '2026-11-13', 'วันเกิด: 03-07-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0595805', 'Boudkhoun Chaipasong', 'female', 'Lào', 'Salavan', 2, '414', DATE '2026-11-13', 'วันเกิด: 24-06-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0622646', 'Vongsaly Vadsana', 'female', 'Lào', 'Salavan', 2, '413', DATE '2026-11-13', 'วันเกิด: 05-10-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0622645', 'Meunlad Sabaithip', 'female', 'Lào', 'Salavan', 2, '414', DATE '2026-11-13', 'วันเกิด: 26-12-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0595804', 'Senthavisouk Vinitsa', 'female', 'Lào', 'Salavan', 2, '414', DATE '2026-11-13', 'วันเกิด: 10-06-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('P3245765', 'Phongsavath Khongtavan', 'female', 'Lào', 'Salavan', 2, '413', DATE '2026-11-13', 'วันเกิด: 21-08-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0632089', 'Sivilay Thipdouangchai', 'female', 'Lào', 'Salavan', 2, '414', DATE '2026-11-13', 'วันเกิด: 04-01-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0591230', 'Donetavan Chansamoud', 'female', 'Lào', 'Salavan', 2, '414', DATE '2026-11-13', 'วันเกิด: 09-03-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0632131', 'Vongnady Palina', 'female', 'Lào', 'Salavan', 2, '414', DATE '2026-11-13', 'วันเกิด: 28-03-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0622002', 'Phommasounthone Thipmany', 'female', 'Lào', 'Salavan', 2, '413', DATE '2026-11-13', 'วันเกิด: 13-03-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0622694', 'Pangvilay Phonemina', 'female', 'Lào', 'Salavan', 2, '511', DATE '2026-11-13', 'วันเกิด: 14-03-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0622644', 'Saengchanthavong Mekkhala', 'female', 'Lào', 'Salavan', 2, '511', DATE '2026-11-13', 'วันเกิด: 22-01-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0625415', 'Khamsopha Saovalak', 'female', 'Lào', 'Salavan', 2, '511', DATE '2026-11-13', 'วันเกิด: 20-09-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0622688', 'Ratthahao Kitsana', 'male', 'Lào', 'Salavan', 2, '512', DATE '2026-11-13', 'วันเกิด: 06-09-1992 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0622726', 'Phothilak Chanthaphone', 'male', 'Lào', 'Salavan', 2, '512', DATE '2026-11-13', 'วันเกิด: 10-11-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0622725', 'Phimphisan Phoukeo', 'male', 'Lào', 'Salavan', 2, '512', DATE '2026-11-13', 'วันเกิด: 19-11-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('P3341181', 'Vongchomsy Kalouna', 'male', 'Lào', 'Salavan', 2, '512', DATE '2026-11-13', 'วันเกิด: 10-03-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0592140', 'Latsamivong Viet', 'male', 'Lào', 'Salavan', 2, '512', DATE '2026-11-13', 'วันเกิด: 18-11-2010 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0593523', 'Singsavath Soukied', 'male', 'Lào', 'Salavan', 2, '512', DATE '2026-11-13', 'วันเกิด: 17-11-2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0604137', 'SINGSAKSITH MOUKDA', 'female', 'Lào', '', 2, '514', DATE '2026-10-20', 'วันเกิด: 29-8-2008 | Dự bị tiếng Việt | HB Đắk Lắk'),
      ('PA0600331', 'MONGMANY BOT', 'female', 'Lào', '', 2, '514', DATE '2026-10-20', 'วันเกิด: 23-7-2008 | Dự bị tiếng Việt | HB Đắk Lắk'),
      ('PA0585638', 'DAODUANGLAR MOUKKY', 'female', 'Lào', '', 2, '514', DATE '2026-10-20', 'วันเกิด: 06-9-2008 | Dự bị tiếng Việt | HB Đắk Lắk'),
      ('PA0607910', 'BOUNPHAN MAYLINNA', 'female', 'Lào', '', 2, '514', DATE '2026-10-20', 'วันเกิด: 12-02-2008 | Dự bị tiếng Việt | HB Đắk Lắk'),
      ('EM9190711', 'He Mengyao', 'female', 'Trung Quốc', '', 3, '101', DATE '2026-10-20', 'วันเกิด: 12-02-2005 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('ER5002136', 'Zeng Yu', 'female', 'Trung Quốc', '', 3, '101', DATE '2026-10-20', 'วันเกิด: 22-03-2005 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('ER2343199', 'Wang Weiwei', 'female', 'Trung Quốc', '', 3, '101', DATE '2026-10-20', 'วันเกิด: 30-09-2005 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('ER2338357', 'Zhang Jingyi', 'female', 'Trung Quốc', '', 3, '101', DATE '2026-10-20', 'วันเกิด: 09-05-2006 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('ER1885225', 'Fang, Shuai', 'male', 'Trung Quốc', '', 3, '102', DATE '2026-10-20', 'วันเกิด: 03-07-2007 | Dự bị tiếng Việt | Tự túc'),
      ('EQ4647582', 'Wu Zhengbo', 'male', 'Trung Quốc', '', 3, '102', DATE '2026-10-20', 'วันเกิด: 23-08-2004 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('ER5039936', 'Jian Jiacheng', 'male', 'Trung Quốc', '', 3, '102', DATE '2026-10-20', 'วันเกิด: 24-08-2004 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('EQ9007805', 'Huang Junkai', 'male', 'Trung Quốc', '', 3, '102', DATE '2026-10-20', 'วันเกิด: 20-09-2005 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('P2554223', 'Phimvongsa Phisitxay', 'male', 'Lào', '', 3, '103', DATE '2026-10-01', 'วันเกิด: 31-07-2009 | วันกลับ: 25/9/2027 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('PA0425791', 'Amphone Phoutthasith', 'male', 'Lào', '', 3, '103', DATE '2026-10-01', 'วันเกิด: 13-07-2008 | วันกลับ: 25/9/2027 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('PA0543627', 'Keobounheuang Saykham', 'male', 'Lào', '', 3, '103', DATE '2026-10-01', 'วันเกิด: 28-03-2009 | วันกลับ: 25/9/2027 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('P3574676', 'Keosomphanh Xaypaxa', 'male', 'Lào', '', 3, '103', DATE '2026-10-01', 'วันเกิด: 12-02-2009 | วันกลับ: 25/9/2027 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('EQ8965316', 'Wu Wei', 'female', 'Trung Quốc', '', 3, '104', DATE '2026-10-20', 'วันเกิด: 06-07-2006 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('ER3849099', 'Liu Yuexin', 'female', 'Trung Quốc', '', 3, '207', DATE '2026-10-20', 'วันเกิด: 14-08-2006 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('ER5000701', 'Xue Ling', 'female', 'Trung Quốc', '', 3, '104', DATE '2026-10-20', 'วันเกิด: 08-03-2006 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('EQ9009079', 'Tian Yazhen', 'female', 'Trung Quốc', '', 3, '104', DATE '2026-10-20', 'วันเกิด: 13-04-2006 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('ER5010936', 'Xu Mengyuan', 'female', 'Trung Quốc', '', 3, '105', DATE '2026-10-20', 'วันเกิด: 22-04-2005 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('EQ8964307', 'Yang Qianqian', 'female', 'Trung Quốc', '', 3, '105', DATE '2026-10-20', 'วันเกิด: 24-08-2006 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('ER1406279', 'Wang Sijin', 'female', 'Trung Quốc', '', 3, '105', DATE '2026-10-20', 'วันเกิด: 28-09-2007 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('ER3831799', 'Feng Zixin', 'female', 'Trung Quốc', '', 3, '105', DATE '2026-10-20', 'วันเกิด: 21-12-2006 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('ER1732783', 'Lyu Yijia', 'female', 'Trung Quốc', '', 3, '106', DATE '2026-10-20', 'วันเกิด: 14-02-2004 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('EM8114023', 'Lin Yihan', 'female', 'Trung Quốc', '', 3, '106', DATE '2026-10-20', 'วันเกิด: 21-11-2005 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('ER1556772', 'Zhu Xintong', 'female', 'Trung Quốc', '', 3, '106', DATE '2026-10-20', 'วันเกิด: 30-07-2006 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('ER266446', 'Wang Yinuo', 'female', 'Trung Quốc', '', 3, '106', DATE '2026-10-20', 'วันเกิด: 17-03-2007 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('P3233065', 'Sihamaya Phoutthida', 'female', 'Lào', '', 3, '107', DATE '2026-10-01', 'วันเกิด: 19-12-2007 | วันกลับ: 25/9/2027 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('PA0491359', 'Vongonchanh Phonephimon', 'female', 'Lào', '', 3, '109', DATE '2026-10-01', 'วันเกิด: 30-10-2008 | วันกลับ: 25/9/2027 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('P3083628', 'Hatsaphone Lilavanh', 'female', 'Lào', '', 3, '107', DATE '2026-10-01', 'วันเกิด: 30-10-2006 | วันกลับ: 25/9/2027 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('PA0535104', 'Onphachanh Souphaphone', 'female', 'Lào', '', 3, '107', DATE '2026-10-01', 'วันเกิด: 22-10-2006 | วันกลับ: 25/9/2027 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('ER5011489', 'Yang Yonghong', 'female', 'Trung Quốc', '', 3, '108', DATE '2026-10-20', 'วันเกิด: 16-08-2004 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('ER5011492', 'Li Wanting', 'female', 'Trung Quốc', '', 3, '108', DATE '2026-10-20', 'วันเกิด: 05-05-2005 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('EQ8991384', 'Yang Hailu', 'female', 'Trung Quốc', '', 3, '108', DATE '2026-10-20', 'วันเกิด: 06-01-2006 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('PA0481622', 'Pakaykham Nounim', 'female', 'Lào', '', 3, '108', DATE '2026-10-20', 'วันเกิด: 24-04-2001 | Chính quy | Hiệp định 2025'),
      ('PA0515197', 'Phommasen Poukham', 'female', 'Lào', '', 3, '109', DATE '2026-10-01', 'วันเกิด: 06-04-1988 | วันกลับ: 25/9/2027 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('PA0506116', 'Singthabouth Khantivong', 'female', 'Lào', '', 3, '109', DATE '2026-10-01', 'วันเกิด: 05-05-2009 | วันกลับ: 25/9/2027 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('P2902908', 'Chanthamith Chindaphone', 'female', 'Lào', '', 3, '109', DATE '2026-10-01', 'วันเกิด: 01-07-2008 | วันกลับ: 25/9/2027 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('P3585391', 'Lasaphon Songkan', 'female', 'Lào', '', 3, '107', DATE '2026-10-01', 'วันเกิด: 04-12-2009 | วันกลับ: 25/9/2027 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('EJ2448338', 'Liu Lixian (lưu Lệ Tiên)', 'female', 'Trung Quốc', '', 3, '110', DATE '2026-10-20', 'วันเกิด: 13-06-1989 | Chính quy | NCS'),
      ('EQ0499393', 'Tian Xiaoke', 'female', 'Trung Quốc', '', 3, '110', DATE '2026-10-20', 'วันเกิด: 02-12-2007 | Chính quy | Đại học'),
      ('EL8142810', 'Liu Weiwei', 'female', 'Trung Quốc', '', 3, '110', DATE '2026-10-20', 'วันเกิด: 20-02-2002 | Chính quy | Thạc sĩ'),
      ('P3348339', 'Saikhao Bouyot', 'female', 'Lào', '', 3, '201', DATE '2026-10-20', 'วันเกิด: 07-04-2005 | Chính quy | Hiệp định 2025'),
      ('P3315791', 'Thanchuea Vilakone', 'female', 'Lào', '', 3, '201', DATE '2026-10-20', 'วันเกิด: 30-09-2007 | Chính quy | Hiệp định 2025'),
      ('P2779606', 'Soukbandit Phanthongchan', 'male', 'Lào', '', 3, '402', DATE '2026-10-20', 'วันเกิด: 14-07-1987 | Chính quy | Hiệp định Bộ'),
      ('P3366815', 'Keokhounmeuang Viset', 'female', 'Lào', '', 3, '202', DATE '2026-10-20', 'วันเกิด: 07-07-2005 | Chính quy | Hiệp định 2025'),
      ('P3340298', 'Somchai Vadsana', 'female', 'Lào', '', 3, '202', DATE '2026-10-20', 'วันเกิด: 04-04-2004 | Chính quy | Hiệp định 2025'),
      ('P3348078', 'Sengdao Deng', 'female', 'Lào', '', 3, '202', DATE '2026-10-20', 'วันเกิด: 04-09-2006 | Chính quy | Hiệp định 2025'),
      ('P3338284', 'Souvanna Som', 'female', 'Lào', '', 3, '202', DATE '2026-10-20', 'วันเกิด: 11-06-2007 | Chính quy | Hiệp định 2025'),
      ('P3309402', 'Siliyavong Athidtiya', 'female', 'Lào', '', 3, '203', DATE '2026-10-20', 'วันเกิด: 13-01-2008 | Chính quy | Hiệp định 2025'),
      ('P3304738', 'Mounpoxai Mouksavanh', 'female', 'Lào', '', 3, '203', DATE '2026-10-20', 'วันเกิด: 29-07-2007 | Chính quy | Hiệp định 2025'),
      ('P2988873', 'Sinnavong Soutthida', 'female', 'Lào', '', 3, '203', DATE '2026-10-01', 'วันเกิด: 16-12-2008 | วันกลับ: 25/9/2027 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('P3612736', 'Alounsavat Pavina', 'female', 'Lào', '', 3, '203', DATE '2026-10-01', 'วันเกิด: 10-09-2008 | วันกลับ: 25/9/2027 | Dự bị tiếng Việt | Hiệp định 2026'),
      ('EQ9006635', 'Li Huihui', 'female', 'Trung Quốc', '', 3, '204', DATE '2026-10-20', 'วันเกิด: 28-02-2004 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('EQ9006602', 'Li Dongju', 'female', 'Trung Quốc', '', 3, '204', DATE '2026-10-20', 'วันเกิด: 20-08-2001 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('EQ9007885', 'Yang Dan', 'female', 'Trung Quốc', '', 3, '204', DATE '2026-10-20', 'วันเกิด: 02-08-2003 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('EQ9006604', 'An Zhiyi', 'female', 'Trung Quốc', '', 3, '204', DATE '2026-10-20', 'วันเกิด: 30-08-2006 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('EN1165379', 'Li Zhiyu', 'female', 'Trung Quốc', '', 3, '205', DATE '2026-10-20', 'วันเกิด: 09-05-1993 | Dự bị tiếng Việt | Tự túc'),
      ('360074101', 'Chou Poting', 'female', 'Đài Loan', '', 3, '205', DATE '2026-10-20', 'วันเกิด: 25-02-2004 | Dự bị tiếng Việt | Tự túc'),
      ('ER5015212', 'Li Jingxian', 'female', 'Trung Quốc', '', 3, '205', DATE '2026-10-20', 'วันเกิด: 20-07-2005 | Dự bị tiếng Việt | ĐH Quý Châu'),
      ('P2611727', 'Tue Xayyalat', 'female', 'Lào', '', 3, '206', DATE '2026-10-20', 'วันเกิด: 11-02-1990 | Chính quy | Hiệp định 2025'),
      ('P2718662', 'Midouanchah Sitthideth', 'female', 'Lào', '', 3, '206', DATE '2026-10-20', 'วันเกิด: 25-06-2005 | Chính quy | Hiệp định 2025'),
      ('P2479554', 'Nouanphachanh Dangboun', 'female', 'Lào', '', 3, '206', DATE '2026-10-20', 'วันเกิด: 17-05-2008 | Chính quy | Học bổng TP'),
      ('P3339702', 'Kinnavong Khuanta', 'female', 'Lào', '', 3, '206', DATE '2026-10-20', 'วันเกิด: 05-10-2007 | Chính quy | Hiệp định 2025'),
      ('P2726503', 'Labao Viengmone', 'female', 'Lào', '', 3, '207', DATE '2026-10-20', 'วันเกิด: 18-05-1901 | Chính quy | Hiệp định 2025'),
      ('P2726578', 'Lattanaphimphone Chindaphet', 'female', 'Lào', '', 3, '207', DATE '2026-10-20', 'วันเกิด: 16-06-2005 | Chính quy | Hiệp định 2025'),
      ('P2757076', 'Sisavath Phayboun', 'female', 'Lào', '', 3, '207', DATE '2026-10-20', 'วันเกิด: 12-12-2002 | Dự bị tiếng Việt | Học bổng TP'),
      ('P2740047', 'Khamphachan Palinya', 'female', 'Lào', '', 3, '208', DATE '2026-10-20', 'วันเกิด: 21-04-2005 | Chính quy | Hiệp định 2025'),
      ('P2724807', 'Chanthavong Aphaphone', 'female', 'Lào', '', 3, '208', DATE '2026-10-20', 'วันเกิด: 26-09-2005 | Chính quy | Hiệp định 2025'),
      ('P2567752', 'Bounsavath Amoeena', 'female', 'Lào', '', 3, '208', DATE '2026-10-20', 'วันเกิด: 27-03-2006 | Chính quy | Hiệp định 2025'),
      ('P2724058', 'Sengsavang Douang Athit', 'female', 'Lào', '', 3, '208', DATE '2026-10-20', 'วันเกิด: 08-12-2005 | Chính quy | Hiệp định 2025'),
      ('EJ7562017', 'Deng Yanjiao/đặng Diễm Kiều', 'female', 'Trung Quốc', '', 3, '209', DATE '2026-10-20', 'วันเกิด: 19-09-1992 | Chính quy | NCS'),
      ('A63375399', 'Teh Jia Rou', 'female', 'Malaysia', '', 3, '209', DATE '2026-10-20', 'วันเกิด: 02-10-1996 | Chính quy | NCS'),
      ('PA0472216', 'Seesouphan Phathoumphone', 'female', 'Lào', '', 3, '301', DATE '2026-10-20', 'วันเกิด: 14-08-2022 | Chính quy'),
      ('PA0467964', 'Inthakoumman Phetsaninda', 'female', 'Lào', '', 3, '301', DATE '2026-10-20', 'วันเกิด: 16-03-2005 | Chính quy'),
      ('P2670781', 'Bouddavong Enny', 'female', 'Lào', '', 3, '301', DATE '2026-10-20', 'วันเกิด: 13-07-2006 | Chính quy'),
      ('PA0623364', 'Khammanivong Doza', 'female', 'Lào', '', 3, '301', DATE '2026-10-20', 'วันเกิด: 18-08-1997 | Chính quy'),
      ('PA0613712', 'Singsouvong Amy', 'female', 'Lào', 'Champasack', 3, '301', DATE '2026-10-20', 'วันเกิด: 07-12-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P3600338', 'Vanthavixay Pongkhuan', 'female', 'Lào', 'Champasack', 3, '301', DATE '2026-10-20', 'วันเกิด: 24-09-2007 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0474068', 'Phommadee Moukda', 'female', 'Lào', '', 3, '302', DATE '2026-10-20', 'วันเกิด: 06-03-2004 | Chính quy'),
      ('PA0443459', 'Sisengnam Phoiphaylinh', 'female', 'Lào', '', 3, '302', DATE '2026-10-20', 'วันเกิด: 12-11-2004 | Chính quy'),
      ('P3377970', 'Leuanvilay Lavady', 'female', 'Lào', '', 3, '302', DATE '2026-10-20', 'วันเกิด: 24-07-2007 | Chính quy'),
      ('P3382549', 'Silitham Anny', 'female', 'Lào', '', 3, '302', DATE '2026-10-20', 'วันเกิด: 14-07-2008 | Chính quy'),
      ('P3382548', 'Vongxalaxith Souknapha', 'female', 'Lào', '', 3, '302', DATE '2026-10-20', 'วันเกิด: 29-06-2007 | Chính quy'),
      ('PA0509407', 'Phedsavanh Naly', 'female', 'Lào', '', 3, '302', DATE '2026-10-20', 'วันเกิด: 07-08-2007 | Chính quy'),
      ('PA0583111', 'Phouypaseth Sisouda', 'female', 'Lào', 'Sekong', 3, '303', DATE '2026-11-10', 'วันเกิด: 13-02-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt | Tự túc'),
      ('P3131932', 'Veunkham Thiengtavanh', 'female', 'Lào', '', 3, '303', DATE '2026-10-20', 'วันเกิด: 09-10-1993 | Chính quy'),
      ('PA0455556', 'Souvannasing Xalysa', 'female', 'Lào', '', 3, '303', DATE '2026-10-20', 'วันเกิด: 18-02-2007 | Chính quy'),
      ('P2719089', 'Chanthakaly Thit Aloun', 'female', 'Lào', '', 3, '303', DATE '2026-10-20', 'วันเกิด: 07-07-2006 | Chính quy'),
      ('Q00053966', 'Vo Thi Dieu Anh', 'female', 'Việt Nam', '', 3, '303', DATE '2026-10-20', 'วันเกิด: 14-02-2008 | Chính quy'),
      ('PA0585625', 'Daoduanglar Deedy', 'female', 'Lào', '', 3, '303', DATE '2026-10-20', 'วันเกิด: 06-09-2008 | Dự bị tiếng Việt'),
      ('PA0458763', 'Lathongsy Maylaylak', 'female', 'Lào', '', 3, '304', DATE '2026-10-20', 'วันเกิด: 05-02-2005 | Chính quy'),
      ('P2775099', 'Keophoxay Phaeva', 'female', 'Lào', '', 3, '304', DATE '2026-10-20', 'วันเกิด: 11-06-2004 | Chính quy'),
      ('P3297961', 'Oudomdy Phitsamay', 'female', 'Lào', '', 3, '304', DATE '2026-10-20', 'วันเกิด: 12-05-2006 | Chính quy'),
      ('P3370776', 'Chanthavong Malisa', 'female', 'Lào', '', 3, '304', DATE '2026-10-20', 'วันเกิด: 16-08-2008 | Chính quy'),
      ('P3104147', 'Lohasath Takham', 'female', 'Lào', '', 3, '304', DATE '2026-10-20', 'วันเกิด: 21-11-2007 | Chính quy'),
      ('P3415788', 'Sayxekaman Saysamay', 'female', 'Lào', '', 3, '304', DATE '2026-10-20', 'วันเกิด: 02-08-2008 | Chính quy'),
      ('P3140957', 'Simmavath Bonik', 'female', 'Lào', '', 3, '305', DATE '2026-10-20', 'วันเกิด: 02-05-2007 | Chính quy'),
      ('P3126142', 'Boupphaphanh Soykeo', 'female', 'Lào', '', 3, '305', DATE '2026-10-20', 'วันเกิด: 03-05-2007 | Chính quy'),
      ('P3126195', 'Sikhounxai Chansamai', 'female', 'Lào', '', 3, '305', DATE '2026-10-20', 'วันเกิด: 14-08-2006 | Chính quy'),
      ('P3046498', 'Khamsouvan Phoutthasone', 'female', 'Lào', '', 3, '305', DATE '2026-10-20', 'วันเกิด: 18-07-2007 | Chính quy'),
      ('P3126144', 'Chanthasouk Suphaluk', 'female', 'Lào', '', 3, '305', DATE '2026-10-20', 'วันเกิด: 29-03-2007 | Chính quy'),
      ('P2773112', 'Ladisa Bouakeo', 'female', 'Lào', '', 3, '305', DATE '2026-10-20', 'วันเกิด: 25-04-2006 | Chính quy'),
      ('P2056368', 'Keosomvang Tadam', 'female', 'Lào', '', 3, '306', DATE '2026-10-20', 'วันเกิด: 06-10-1991 | Chính quy'),
      ('PA0311154', 'Phatthafong Bouapha', 'female', 'Lào', '', 3, '306', DATE '2026-10-20', 'วันเกิด: 07-09-1990 | Chính quy'),
      ('P2780597', 'Thammakod Vanpheng', 'female', 'Lào', '', 3, '306', DATE '2026-10-20', 'วันเกิด: 06-06-1992 | Chính quy'),
      ('P2756786', 'Viengxay Viengdalay', 'female', 'Lào', '', 3, '306', DATE '2026-10-20', 'วันเกิด: 10-09-1993 | Chính quy'),
      ('PA0573066', 'Bounyadet Alisa', 'female', 'Lào', 'Champasack', 3, '306', DATE '2026-10-20', 'วันเกิด: 05-07-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0580901', 'Chanthabandit Inthawar', 'female', 'Lào', 'Champasack', 3, '306', DATE '2026-10-20', 'วันเกิด: 22-06-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0606724', 'Latdavanh Keomanyxai', 'female', 'Lào', '', 3, '307', DATE '2026-10-20', 'วันเกิด: 23-02-1997 | Chính quy'),
      ('P3423896', 'Ounpasert Kaikeo', 'female', 'Lào', '', 3, '307', DATE '2026-10-20', 'วันเกิด: 13-10-1988 | Chính quy'),
      ('PA0589895', 'Bouapha Lanoy', 'female', 'Lào', '', 3, '307', DATE '2026-10-20', 'วันเกิด: 11-11-1987 | Chính quy'),
      ('PA0579957', 'Thepsouvanh Mesa', 'female', 'Lào', 'Champasack', 3, '307', DATE '2026-10-20', 'วันเกิด: 16-04-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0589008', 'Boutchanya Vanpheng', 'female', 'Lào', 'Champasack', 3, '307', DATE '2026-10-20', 'วันเกิด: 13-02-2006 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0583709', 'Xaythanasy Olady', 'female', 'Lào', 'Champasack', 3, '307', DATE '2026-10-20', 'วันเกิด: 13-05-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0508192', 'Xayyavong Maninout', 'female', 'Lào', '', 3, '308', DATE '2026-10-20', 'วันเกิด: 18-10-2007 | Chính quy'),
      ('P3071952', 'Soulivong Phoutdavanh', 'female', 'Lào', '', 3, '308', DATE '2026-10-20', 'วันเกิด: 06-07-2006 | Chính quy'),
      ('PA0470080', 'Manotham Kaikham', 'female', 'Lào', '', 3, '308', DATE '2026-10-20', 'วันเกิด: 18-10-2005 | Chính quy'),
      ('P3068798', 'Phetdavan Inthila', 'female', 'Lào', '', 3, '308', DATE '2026-10-20', 'วันเกิด: 01-11-2007 | Chính quy'),
      ('P3416824', 'Chanthavong Thipphaphone', 'female', 'Lào', '', 3, '308', DATE '2026-10-20', 'วันเกิด: 08-05-2007 | Chính quy'),
      ('P2775227', 'Ketkesone Poupe', 'female', 'Lào', '', 3, '309', DATE '2026-10-20', 'วันเกิด: 27-05-2006 | Chính quy'),
      ('PA0526944', 'Nengnouvang Maimee', 'female', 'Lào', 'Borikhamxay', 3, '309', DATE '2026-10-20', 'วันเกิด: 15-09-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0567460', 'Thepbouly Keomanikham', 'female', 'Lào', 'Borikhamxay', 3, '309', DATE '2026-10-20', 'วันเกิด: 15-10-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0554383', 'Xionglavang Phanlany', 'female', 'Lào', 'Borikhamxay', 3, '309', DATE '2026-10-20', 'วันเกิด: 22-01-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0556019', 'Saxayyalath Kaykeo', 'female', 'Lào', 'Borikhamxay', 3, '309', DATE '2026-10-20', 'วันเกิด: 19-09-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0579244', 'Singmavong Souksengdao', 'female', 'Lào', 'Borikhamxay', 3, '309', DATE '2026-10-20', 'วันเกิด: 12-09-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P2742861', 'Phongphapheune Porla', 'female', 'Lào', '', 3, '310', DATE '2026-10-20', 'วันเกิด: 05-05-1998 | Chính quy'),
      ('P2709356', 'Xaphouvong Aisavanh', 'female', 'Lào', '', 3, '310', DATE '2026-10-20', 'วันเกิด: 14-12-2005 | Chính quy'),
      ('P2742199', 'Phommaket Hatsady', 'female', 'Lào', '', 3, '310', DATE '2026-10-20', 'วันเกิด: 24-11-2005 | Chính quy'),
      ('P2470718', 'Phetmeuangneua Thao', 'female', 'Lào', '', 3, '310', DATE '2026-10-20', 'วันเกิด: 06-12-2004 | Chính quy'),
      ('P2745878', 'Xaiyasith Yoi', 'female', 'Lào', '', 3, '310', DATE '2026-10-20', 'วันเกิด: 18-11-2003 | Chính quy'),
      ('P2758124', 'Luangchom Sanga', 'female', 'Lào', '', 3, '310', DATE '2026-10-20', 'วันเกิด: 03-06-2006 | Chính quy'),
      ('P3395579', 'Chansomphou Khansai', 'female', 'Lào', '', 3, '401', DATE '2026-10-20', 'วันเกิด: 15-01-1992 | Chính quy'),
      ('PA0513831', 'Kanyaphone Ondavong', 'female', 'Lào', '', 3, '401', DATE '2026-10-20', 'วันเกิด: 09-12-1989 | Chính quy'),
      ('P3466056', 'Xaiyanthone Khonesavanh', 'female', 'Lào', '', 3, '401', DATE '2026-10-20', 'วันเกิด: 24-02-1997 | Chính quy'),
      ('PA0613447', 'Boutsili Daling', 'female', 'Lào', 'Champasack', 3, '401', DATE '2026-10-20', 'วันเกิด: 03-05-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P2639626', 'Dangvina Minta', 'female', 'Lào', 'Champasack', 3, '401', DATE '2026-10-24', 'วันเกิด: 04-09-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt | HB Hội người Việt'),
      ('PA0583245', 'Phouangchanpheang Pasit', 'male', 'Lào', 'Sekong', 3, '506', DATE '2026-11-10', 'วันเกิด: 20-05-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt | Tự túc'),
      ('P3060238', 'Thammavong Meexai', 'male', 'Lào', '', 3, '403', DATE '2026-10-20', 'วันเกิด: 10-11-2008 | HB Đắk Lắk'),
      ('P3085239', 'Khamphoumy Sayyai', 'male', 'Lào', '', 3, '402', DATE '2026-10-20', 'วันเกิด: 31-3-2005 | HB Đắk Lắk'),
      ('P3382491', 'Soulixay Soukmixay', 'male', 'Lào', '', 3, '404', DATE '2026-10-20', 'วันเกิด: 22-09-2006 | Chính quy'),
      ('PA0474263', 'Douanthavichine Souvanam', 'male', 'Lào', '', 3, '405', DATE '2026-10-20', 'วันเกิด: 10-11-1998 | Chính quy'),
      ('P3116654', 'Thanongsak Thavixap', 'male', 'Lào', 'Borikhamxay', 3, '405', DATE '2026-10-20', 'วันเกิด: 07-12-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P3583910', 'Thipphachan Thanongsin', 'male', 'Lào', 'Borikhamxay', 3, '405', DATE '2026-10-20', 'วันเกิด: 20-01-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0567930', 'Keosavang Xayxana', 'male', 'Lào', 'Borikhamxay', 3, '405', DATE '2026-10-20', 'วันเกิด: 18-05-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P2643352', 'Siyavong Khamhou', 'male', 'Lào', '', 3, '406', DATE '2026-10-20', 'วันเกิด: 03-04-2002 | Chính quy'),
      ('P3138760', 'Larkhamphang Seeda', 'male', 'Lào', '', 3, '406', DATE '2026-10-20', 'วันเกิด: 11-02-2003 | Chính quy'),
      ('P2943520', 'Inthalangsy Panyaphone', 'male', 'Lào', '', 3, '406', DATE '2026-10-20', 'วันเกิด: 20-07-2006 | Chính quy'),
      ('P3242413', 'Nanthanavone Chieng', 'male', 'Lào', 'Savannakhet', 3, '406', DATE '2026-10-20', 'วันเกิด: 07-05-1986 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0613195', 'Taiyavong Souvannahongthong', 'male', 'Lào', 'Savannakhet', 3, '406', DATE '2026-10-20', 'วันเกิด: 04-08-1993 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P3543342', 'Phomsamouth Sithsaved', 'male', 'Lào', 'Savannakhet', 3, '406', DATE '2026-10-20', 'วันเกิด: 12-03-1990 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P3416819', 'Souliyaphan Lexlai', 'male', 'Lào', '', 3, '407', DATE '2026-10-20', 'วันเกิด: 08-07-2007 | Chính quy'),
      ('P3422907', 'Oudomxayxanavong Phoukham', 'male', 'Lào', '', 3, '407', DATE '2026-10-20', 'วันเกิด: 09-10-2007 | Chính quy'),
      ('P2756882', 'Xayyatiew Phoutsana', 'male', 'Lào', '', 3, '407', DATE '2026-10-20', 'วันเกิด: 26-10-2005 | Chính quy'),
      ('P2744623', 'Silaphet Thit', 'male', 'Lào', '', 3, '407', DATE '2026-10-20', 'วันเกิด: 03-03-2004 | Chính quy'),
      ('P2740876', 'Vilasan Sommixay', 'male', 'Lào', '', 3, '407', DATE '2026-10-20', 'วันเกิด: 08-02-1990 | Chính quy'),
      ('P2696343', 'Phaisith Xaypeexa', 'male', 'Lào', 'Savannakhet', 3, '407', DATE '2026-10-20', 'วันเกิด: 03-05-2007 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P2798187', 'Vongladtana Sengpheenith', 'male', 'Lào', '', 3, '408', DATE '2026-10-20', 'วันเกิด: 29-07-1988 | Chính quy'),
      ('PA0445175', 'Xayavong Somphone', 'male', 'Lào', '', 3, '408', DATE '2026-10-20', 'วันเกิด: 05-03-1985 | Chính quy'),
      ('P1767213', 'Khamkhosy Thonglone', 'male', 'Lào', '', 3, '408', DATE '2026-10-20', 'วันเกิด: 06-01-1994 | Chính quy'),
      ('PA0453050', 'Xaiyaseng Phonpaseuth', 'male', 'Lào', '', 3, '408', DATE '2026-10-20', 'วันเกิด: 11/10/200 | Chính quy'),
      ('P2391160', 'Tanvilay Khamchanh', 'male', 'Lào', '', 3, '408', DATE '2026-10-20', 'วันเกิด: 23-12-2002 | Chính quy'),
      ('PA0582862', 'Itsala Hatkhounmy', 'male', 'Lào', 'Savannakhet', 3, '408', DATE '2026-10-20', 'วันเกิด: 16-07-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0504126', 'Samanochack Pysa', 'male', 'Lào', '', 3, '409', DATE '2026-10-20', 'วันเกิด: 15-03-2007 | Chính quy'),
      ('PA0466793', 'Xaiyasing Fim', 'male', 'Lào', '', 3, '409', DATE '2026-10-20', 'วันเกิด: 26-07-2005 | Chính quy'),
      ('P2678073', 'Thepsoulivong Syvone', 'male', 'Lào', '', 3, '409', DATE '2026-10-20', 'วันเกิด: 13-05-2003 | Chính quy'),
      ('P2283184', 'Xaiyasith Khamko', 'male', 'Lào', '', 3, '409', DATE '2026-10-20', 'วันเกิด: 17-07-1999 | Chính quy'),
      ('P3250014', 'Teumthavikhoun Thavixoik', 'male', 'Lào', '', 3, '409', DATE '2026-10-20', 'วันเกิด: 10-12-2006 | Học lại Tiếng Việt | Tự túc'),
      ('P3114832', 'Sengvilay Ekkasith', 'male', 'Lào', 'Savannakhet', 3, '509', DATE '2026-10-20', 'วันเกิด: 09-11-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0372598', 'Soulichanh Souktisone', 'male', 'Lào', '', 3, '410', DATE '2026-10-20', 'วันเกิด: 17-05-2003 | Chính quy'),
      ('P3423795', 'Keosouvanh Ovia', 'male', 'Lào', '', 3, '410', DATE '2026-10-20', 'วันเกิด: 17-07-2007 | Chính quy'),
      ('PA0417922', 'Mivapadith Anatda', 'male', 'Lào', '', 3, '410', DATE '2026-10-20', 'วันเกิด: 26-09-2007 | Chính quy'),
      ('P3134629', 'Sisoulath Souvannaphoum', 'male', 'Lào', '', 3, '410', DATE '2026-10-20', 'วันเกิด: 16-09-2006 | Chính quy'),
      ('P3013217', 'Souvannasing Thatsaphone', 'male', 'Lào', 'Savannakhet', 3, '410', DATE '2026-10-20', 'วันเกิด: 07-08-2007 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0521274', 'Vongxay Kitsanonh', 'male', 'Lào', 'Savannakhet', 3, '410', DATE '2026-10-20', 'วันเกิด: 12-05-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0508843', 'Meuansen Souksavanh', 'male', 'Lào', '', 3, '501', DATE '2026-10-20', 'วันเกิด: 20-10-2006 | Học lại Tiếng Việt | Tự túc'),
      ('P3449092', 'Phurybounxom Vilayvanh', 'male', 'Lào', '', 3, '501', DATE '2026-10-20', 'วันเกิด: 14-10-2007 | Học lại Tiếng Việt | Tự túc'),
      ('P2894520', 'Bouabane Xaiyavong', 'male', 'Lào', '', 3, '501', DATE '2026-10-20', 'วันเกิด: 19-04-2007 | Học lại Tiếng Việt | Tự túc'),
      ('PA0509396', 'Phommasan Lex', 'male', 'Lào', '', 3, '501', DATE '2026-10-20', 'วันเกิด: 15-11-1996 | Chính quy'),
      ('P3095965', 'Xaisana Khambai', 'male', 'Lào', '', 3, '502', DATE '2026-10-20', 'วันเกิด: 25-03-1992 | Chính quy'),
      ('P3133478', 'Keomala Korlakanh', 'male', 'Lào', '', 3, '502', DATE '2026-10-20', 'วันเกิด: 30-01-1986 | Chính quy'),
      ('P3115953', 'Yuangyayia Xola', 'male', 'Lào', '', 3, '502', DATE '2026-10-20', 'วันเกิด: 24-09-1994 | Chính quy'),
      ('P3148960', 'Tonkeo Korlakan', 'male', 'Lào', '', 3, '502', DATE '2026-10-20', 'วันเกิด: 30-06-1990 | Chính quy'),
      ('P3114503', 'Joummaly Souksawai', 'male', 'Lào', '', 3, '502', DATE '2026-10-20', 'วันเกิด: 24-04-1992 | Chính quy'),
      ('PA0479515', 'Khanthachak Soulivong', 'male', 'Lào', '', 3, '502', DATE '2026-10-20', 'วันเกิด: 06-03-1990 | Chính quy'),
      ('P3071498', 'Vidathong Sinxay', 'male', 'Lào', '', 3, '503', DATE '2026-10-20', 'วันเกิด: 15-07-2005 | Chính quy'),
      ('P2377091', 'Khatnikhone Kesan', 'male', 'Lào', '', 3, '503', DATE '2026-10-20', 'วันเกิด: 10-04-2002 | Chính quy'),
      ('P2719159', 'Vongsena Sauphasith', 'male', 'Lào', '', 3, '503', DATE '2026-10-20', 'วันเกิด: 07-02-2005 | Chính quy'),
      ('P2773098', 'Keo Onla Vilavong', 'male', 'Lào', '', 3, '403', DATE '2026-10-20', 'วันเกิด: 09-02-1986 | Chính quy'),
      ('P607808', 'Chanthavisouk Satsamay', 'male', 'Lào', '', 3, '503', DATE '2026-10-20', 'วันเกิด: 15-03-1984 | Chính quy'),
      ('P2435185', 'Viengdavong Vilaythong', 'male', 'Lào', '', 3, '503', DATE '2026-10-20', 'วันเกิด: 12-03-1986 | Chính quy'),
      ('P3373297', 'Phonesavanh Somnao', 'male', 'Lào', '', 3, '504', DATE '2026-10-20', 'วันเกิด: 11-10-1988 | Chính quy'),
      ('PA0301411', 'Ladsavath Sathaphone', 'male', 'Lào', '', 3, '504', DATE '2026-10-20', 'วันเกิด: 04-10-1993 | Chính quy'),
      ('Q00476501', 'Võ Đại Quý', 'male', 'Việt Nam', '', 3, '504', DATE '2026-10-20', 'วันเกิด: 07-09-2007 | Chính quy'),
      ('P34088779', 'Khamthavong Pet', 'male', 'Lào', '', 3, '504', DATE '2026-10-20', 'วันเกิด: 13-03-2006 | Chính quy'),
      ('P3398961', 'Nunthasen Phoudthavee', 'male', 'Lào', '', 3, '504', DATE '2026-10-20', 'วันเกิด: 22-03-2006 | Chính quy'),
      ('P2941387', 'Chanthavong Phounsouk', 'male', 'Lào', 'Savannakhet', 3, '504', DATE '2026-10-20', 'วันเกิด: 12-09-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0521733', 'Southammakoth Phoutthasack', 'male', 'Lào', 'Sekong', 3, '505', DATE '2026-11-10', 'วันเกิด: 10-03-1993 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('P2757166', 'Xayyakeopoukham Bouaxay', 'male', 'Lào', 'Sekong', 1, '105', DATE '2026-11-10', 'วันเกิด: 05-04-1989 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0611985', 'Sengkhambai Khonesavanh', 'male', 'Lào', 'Sekong', 3, '505', DATE '2026-11-10', 'วันเกิด: 14-09-1988 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0598131', 'Seelibounlieng Aekkavout', 'male', 'Lào', 'Sekong', 3, '505', DATE '2026-11-10', 'วันเกิด: 15-10-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0611104', 'Maniseng Thongphan', 'male', 'Lào', 'Sekong', 3, '505', DATE '2026-11-10', 'วันเกิด: 17-11-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0571132', 'Xaykeoyavong Dino', 'male', 'Lào', 'Sekong', 3, '506', DATE '2026-11-10', 'วันเกิด: 01-10-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0509217', 'Champasong Manixay', 'male', 'Lào', '', 3, '505', DATE '2026-10-20', 'วันเกิด: 04-10-2026 | Học lại tiếng Việt | Tự túc'),
      ('PA0602061', 'Malixay Thenda', 'male', 'Lào', 'Sekong', 3, '506', DATE '2026-11-10', 'วันเกิด: 28-01-2010 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0612635', 'Vatsanga Sengsanamxai', 'male', 'Lào', 'Sekong', 3, '506', DATE '2026-11-10', 'วันเกิด: 18-08-2004 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0607915', 'Phaxay Kanlaya', 'male', 'Lào', 'Sekong', 3, '506', DATE '2026-11-10', 'วันเกิด: 27-09-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0607912', 'Mengmasone Chonny', 'male', 'Lào', 'Sekong', 3, '506', DATE '2026-11-10', 'วันเกิด: 21-02-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0597676', 'Keoxaiyavong Kongkham', 'male', 'Lào', 'Sekong', 2, '412', DATE '2026-11-10', 'วันเกิด: 29-07-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('P3378087', 'Sonechaleun Khamsing', 'male', 'Lào', 'Sekong', 3, '507', DATE '2026-11-10', 'วันเกิด: 31-08-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0600307', 'Keophichit Khonesavanh', 'male', 'Lào', 'Sekong', 3, '507', DATE '2026-11-10', 'วันเกิด: 29-07-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0561174', 'Natsavan Sonethidate', 'male', 'Lào', 'Sekong', 3, '507', DATE '2026-11-10', 'วันเกิด: 05-10-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0574342', 'Manivanh Milo', 'male', 'Lào', 'Sekong', 3, '507', DATE '2026-11-10', 'วันเกิด: 10-10-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt'),
      ('PA0600320', 'Chanthavong Tavan', 'male', 'Lào', 'Sekong', 3, '507', DATE '2026-11-10', 'วันเกิด: 17-08-2008 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt | Tự túc'),
      ('P3349425', 'Keopaseuth Xayaphone', 'male', 'Lào', 'Champasack', 3, '508', DATE '2026-10-20', 'วันเกิด: 18-08-2007 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P3613460', 'Heaungsack Vinda', 'male', 'Lào', 'Champasack', 3, '508', DATE '2026-10-20', 'วันเกิด: 18-12-2007 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P3345383', 'Chanthaphasouk Khampaseut', 'male', 'Lào', 'Champasack', 3, '501', DATE '2026-10-20', 'วันเกิด: 30-12-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0613403', 'Siphandone Khounthavy', 'male', 'Lào', 'Champasack', 3, '509', DATE '2026-10-20', 'วันเกิด: 14-09-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P3014517', 'Sombatdouang Bounpaseut', 'male', 'Lào', 'Champasack', 3, '509', DATE '2026-10-20', 'วันเกิด: 18-04-2007 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0615913', 'Luesasin Phetnikone', 'male', 'Lào', 'Champasack', 3, '508', DATE '2026-10-20', 'วันเกิด: 05-02-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0533874', 'Sibounheuang Thepvilay', 'male', 'Lào', 'Champasack', 3, '508', DATE '2026-10-20', 'วันเกิด: 21-08-2007 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P3103754', 'Vongsakda Sakpasit', 'male', 'Lào', 'Champasack', 3, '509', DATE '2026-10-20', 'วันเกิด: 07-02-2005 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0539919', 'Douangsavanh Saithang', 'male', 'Lào', 'Champasack', 2, '412', DATE '2026-10-20', 'วันเกิด: 03-08-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P2726012', 'Keochampa Bounkeuth', 'male', 'Lào', 'Champasack', 3, '509', DATE '2026-10-20', 'วันเกิด: 04-10-2009 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0311335', 'Xayaseng Xayasak', 'male', 'Lào', 'Champasack', 3, '510', DATE '2026-10-20', 'วันเกิด: 30-01-1997 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('P2975768', 'Thongpasome Laphaxay', 'male', 'Lào', 'Champasack', 3, '510', DATE '2026-10-20', 'วันเกิด: 10-09-1981 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0613588', 'Butthavi Chanthakaisone', 'male', 'Lào', 'Champasack', 3, '510', DATE '2026-10-20', 'วันเกิด: 24-01-1992 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0612427', 'Muen Anukoun Soukvixai', 'male', 'Lào', 'Champasack', 3, '510', DATE '2026-10-20', 'วันเกิด: 10-10-1992 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt'),
      ('PA0620185', 'Chanlivong Vongsavanh', 'male', 'Lào', 'Champasack', 3, '508', DATE '2026-10-20', 'วันเกิด: 30-10-2006 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt | HB Hội người Việt'),
      ('P3339285', 'Vilaysack Somlak', 'male', 'Lào', 'Champasack', 3, '510', DATE '2026-10-24', 'วันเกิด: 30-10-2006 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt | HB Hội người Việt'),
      ('P2841599', 'Senthavisouk Xayyasit', 'male', 'Lào', 'Champasack', 3, '508', DATE '2026-10-24', 'วันเกิด: 18-10-2008 | วันกลับ: 2027-10-20 | Dự bị tiếng Việt | HB Hội người Việt'),
      ('PA0616321', 'Khouamany Samakkhy', 'male', 'Lào', 'Sekong', 2, '114', DATE '2026-11-10', 'วันเกิด: 21/8/2009 | วันกลับ: 20/10/2027 | Dự bị tiếng Việt | Tự túc')
    ) AS st(student_code, full_name, gender, country, province, b_num, r_num, check_in, notes)
  LOOP
    v_bld_id := CASE rec.b_num WHEN 1 THEN v_bld_1 WHEN 2 THEN v_bld_2 ELSE v_bld_3 END;
    SELECT id INTO v_room_id FROM public.rooms
      WHERE building_id = v_bld_id AND (room_number = rec.r_num OR room_number ~ ('(^|\D)' || rec.r_num || '$')) LIMIT 1;
    INSERT INTO public.members (student_code, full_name, gender, country, province, phone, room_id, check_in_date, status, notes)
    VALUES (rec.student_code, rec.full_name, rec.gender, rec.country, rec.province, '', v_room_id, rec.check_in, 'active', rec.notes)
    ON CONFLICT (student_code) DO UPDATE SET
      full_name = EXCLUDED.full_name,
      gender = EXCLUDED.gender,
      country = EXCLUDED.country,
      province = CASE WHEN EXCLUDED.province <> '' THEN EXCLUDED.province ELSE public.members.province END,
      room_id = EXCLUDED.room_id,
      status = 'active',
      notes = EXCLUDED.notes;
  END LOOP;

  -- 4. Restore room capacity to GREATEST(6, actual occupancy) and refresh status
  UPDATE public.rooms r SET capacity = GREATEST(6, (SELECT COUNT(*) FROM public.members m WHERE m.room_id = r.id AND m.status IN ('active', 'on_leave')));

  UPDATE public.rooms r SET status = CASE
    WHEN r.status = 'maintenance' THEN 'maintenance'
    WHEN (SELECT COUNT(*) FROM public.members m WHERE m.room_id = r.id AND m.status IN ('active', 'on_leave')) >= r.capacity THEN 'full'
    ELSE 'available'
  END;
END $$;
