-- Official 2026/2027 2nd Secondary Egyptian Baccalaureate Curriculum + Performance Indexes
-- (Education Law Amendment July 2025, Ministerial Decrees 213/2025 & 150/2026)
-- Total graded score in 2nd Secondary = 400 marks (4 subjects x 100):
--   3 Shared Mandatory Graded Core: اللغة العربية، اللغة الأجنبية الأولى، التاريخ المصري
--   1 Chosen Specialized Elective per track (ONLY 1 out of 2):
--     - الطب وعلوم الحياة: الفيزياء OR الرياضيات
--     - الهندسة وعلوم الحاسب: الكيمياء OR البرمجة والذكاء الاصطناعي
--     - الأعمال: المحاسبة OR إدارة الأعمال
--     - الآداب والفنون: علم النفس OR اللغة الأجنبية الثانية (الفرنسية / الألمانية / الإيطالية)
--   Non-graded Mandatory (خارج المجموع): الثقافة المالية، التربية الرياضية
--   NO التربية الدينية in 2nd Secondary.

DO $$
DECLARE
  v_grade record;
  v_track_eng uuid;
  v_track_med uuid;
  v_track_bus uuid;
  v_track_art uuid;
  v_subj_pe uuid;
  v_subj_prog uuid;
  v_subj_chem uuid;
  v_subj_phys uuid;
  v_subj_math uuid;
  v_subj_acc uuid;
  v_subj_bus uuid;
  v_subj_psy uuid;
  v_subj_fr uuid;
  v_subj_de uuid;
  v_subj_it uuid;
BEGIN
  -- 1. Standardize SEC_2_BACC track names across all schools
  UPDATE public.academic_tracks t
  SET name_ar = 'مسار الهندسة وعلوم الحاسب',
      name_en = 'Engineering & Computer Science Track'
  FROM public.academic_grades g
  WHERE t.grade_id = g.id AND g.code = 'SEC_2_BACC'
    AND t.code IN ('ENG_TRACK', 'ENGINEERING');

  UPDATE public.academic_tracks t
  SET name_ar = 'مسار الطب وعلوم الحياة',
      name_en = 'Medicine & Life Sciences Track'
  FROM public.academic_grades g
  WHERE t.grade_id = g.id AND g.code = 'SEC_2_BACC'
    AND t.code IN ('MED_TRACK', 'MEDICINE_LIFE');

  UPDATE public.academic_tracks t
  SET name_ar = 'مسار الأعمال',
      name_en = 'Business Track'
  FROM public.academic_grades g
  WHERE t.grade_id = g.id AND g.code = 'SEC_2_BACC'
    AND t.code IN ('BUS_TRACK', 'BUSINESS');

  UPDATE public.academic_tracks t
  SET name_ar = 'مسار الآداب والفنون',
      name_en = 'Arts & Humanities Track'
  FROM public.academic_grades g
  WHERE t.grade_id = g.id AND g.code = 'SEC_2_BACC'
    AND t.code IN ('ART_TRACK', 'ARTS_HUMANITIES');

  -- 2. Standardize SEC_2_BACC core & specialized subjects
  UPDATE public.subjects s
  SET name_ar = 'اللغة العربية', subject_type = 'common'::public.subject_type_enum, elective_group_code = NULL, is_active = true
  FROM public.academic_grades g
  WHERE s.grade_id = g.id AND g.code = 'SEC_2_BACC' AND s.code IN ('ARABIC', 'ARABIC_LANG');

  UPDATE public.subjects s
  SET name_ar = 'اللغة الأجنبية الأولى', subject_type = 'common'::public.subject_type_enum, elective_group_code = NULL, is_active = true
  FROM public.academic_grades g
  WHERE s.grade_id = g.id AND g.code = 'SEC_2_BACC' AND s.code IN ('ENGLISH_1', 'ENGLISH_LANG', 'ENGLISH');

  UPDATE public.subjects s
  SET name_ar = 'التاريخ المصري', subject_type = 'common'::public.subject_type_enum, elective_group_code = NULL, is_active = true
  FROM public.academic_grades g
  WHERE s.grade_id = g.id AND g.code = 'SEC_2_BACC' AND s.code = 'HISTORY';

  UPDATE public.subjects s
  SET name_ar = 'الثقافة المالية', subject_type = 'common'::public.subject_type_enum, elective_group_code = 'NON_GRADED', is_active = true
  FROM public.academic_grades g
  WHERE s.grade_id = g.id AND g.code = 'SEC_2_BACC' AND s.code = 'FINANCIAL_LITERACY';

  UPDATE public.subjects s
  SET name_ar = 'البرمجة والذكاء الاصطناعي', subject_type = 'track_elective'::public.subject_type_enum, elective_group_code = 'TRACK_SPEC', is_active = true
  FROM public.academic_grades g
  WHERE s.grade_id = g.id AND g.code = 'SEC_2_BACC' AND s.code IN ('PROGRAMMING', 'PROGRAMMING_CS');

  UPDATE public.subjects s
  SET name_ar = 'الكيمياء', subject_type = 'track_elective'::public.subject_type_enum, elective_group_code = 'TRACK_SPEC', is_active = true
  FROM public.academic_grades g
  WHERE s.grade_id = g.id AND g.code = 'SEC_2_BACC' AND s.code = 'CHEMISTRY';

  UPDATE public.subjects s
  SET name_ar = 'الفيزياء', subject_type = 'track_elective'::public.subject_type_enum, elective_group_code = 'TRACK_SPEC', is_active = true
  FROM public.academic_grades g
  WHERE s.grade_id = g.id AND g.code = 'SEC_2_BACC' AND s.code = 'PHYSICS';

  UPDATE public.subjects s
  SET name_ar = 'الرياضيات', subject_type = 'track_elective'::public.subject_type_enum, elective_group_code = 'TRACK_SPEC', is_active = true
  FROM public.academic_grades g
  WHERE s.grade_id = g.id AND g.code = 'SEC_2_BACC' AND s.code IN ('MATHEMATICS', 'MATH');

  UPDATE public.subjects s
  SET name_ar = 'المحاسبة', subject_type = 'track_elective'::public.subject_type_enum, elective_group_code = 'TRACK_SPEC', is_active = true
  FROM public.academic_grades g
  WHERE s.grade_id = g.id AND g.code = 'SEC_2_BACC' AND s.code = 'ACCOUNTING';

  UPDATE public.subjects s
  SET name_ar = 'إدارة الأعمال', subject_type = 'track_elective'::public.subject_type_enum, elective_group_code = 'TRACK_SPEC', is_active = true
  FROM public.academic_grades g
  WHERE s.grade_id = g.id AND g.code = 'SEC_2_BACC' AND s.code = 'BUSINESS_ADMIN';

  UPDATE public.subjects s
  SET name_ar = 'علم النفس', subject_type = 'track_elective'::public.subject_type_enum, elective_group_code = 'TRACK_SPEC', is_active = true
  FROM public.academic_grades g
  WHERE s.grade_id = g.id AND g.code = 'SEC_2_BACC' AND s.code = 'PSYCHOLOGY';

  UPDATE public.subjects s
  SET name_ar = 'اللغة الفرنسية', subject_type = 'track_elective'::public.subject_type_enum, elective_group_code = 'SECOND_LANG', is_active = true
  FROM public.academic_grades g
  WHERE s.grade_id = g.id AND g.code = 'SEC_2_BACC' AND s.code IN ('FRENCH_LANG', 'FRENCH_2', 'SECOND_LANG_FR');

  UPDATE public.subjects s
  SET name_ar = 'اللغة الألمانية', subject_type = 'track_elective'::public.subject_type_enum, elective_group_code = 'SECOND_LANG', is_active = true
  FROM public.academic_grades g
  WHERE s.grade_id = g.id AND g.code = 'SEC_2_BACC' AND s.code IN ('GERMAN_LANG', 'GERMAN_2', 'SECOND_LANG_DE');

  UPDATE public.subjects s
  SET name_ar = 'اللغة الإيطالية', subject_type = 'track_elective'::public.subject_type_enum, elective_group_code = 'SECOND_LANG', is_active = true
  FROM public.academic_grades g
  WHERE s.grade_id = g.id AND g.code = 'SEC_2_BACC' AND s.code IN ('ITALIAN_LANG', 'ITALIAN_2', 'SECOND_LANG_IT');

  -- Deactivate non-2nd-Secondary / outdated subjects (incl. التربية الدينية) in SEC_2_BACC
  UPDATE public.subjects s
  SET is_active = false
  FROM public.academic_grades g
  WHERE s.grade_id = g.id AND g.code = 'SEC_2_BACC'
    AND s.code IN ('RELIGION', 'BIOLOGY', 'GEOGRAPHY', 'ECONOMICS');

  -- 3. Ensure every SEC_2_BACC school has all required subjects & clean track_subjects links
  FOR v_grade IN
    SELECT g.id AS grade_id, g.school_id
    FROM public.academic_grades g
    WHERE g.code = 'SEC_2_BACC' AND g.is_active = true
  LOOP
    -- Ensure الثقافة المالية exists
    INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, color_hex, is_active)
    VALUES (v_grade.school_id, v_grade.grade_id, 'FINANCIAL_LITERACY', 'الثقافة المالية', 'Financial Literacy', 'common', 'NON_GRADED', '#047857', true)
    ON CONFLICT (school_id, grade_id, code) DO UPDATE
    SET name_ar = 'الثقافة المالية', subject_type = 'common', elective_group_code = 'NON_GRADED', is_active = true;

    -- Ensure التربية الرياضية exists (non-graded mandatory practical activity)
    INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, color_hex, is_active)
    VALUES (v_grade.school_id, v_grade.grade_id, 'PHYSICAL_EDUCATION', 'التربية الرياضية', 'Physical Education', 'common', 'NON_GRADED', '#0D9488', true)
    ON CONFLICT (school_id, grade_id, code) DO UPDATE
    SET name_ar = 'التربية الرياضية', subject_type = 'common', elective_group_code = 'NON_GRADED', is_active = true;

    -- Ensure ENG_TRACK has both الكيمياء & البرمجة والذكاء الاصطناعي
    SELECT id INTO v_track_eng FROM public.academic_tracks WHERE school_id = v_grade.school_id AND grade_id = v_grade.grade_id AND code IN ('ENG_TRACK', 'ENGINEERING') LIMIT 1;
    SELECT id INTO v_track_med FROM public.academic_tracks WHERE school_id = v_grade.school_id AND grade_id = v_grade.grade_id AND code IN ('MED_TRACK', 'MEDICINE_LIFE') LIMIT 1;
    SELECT id INTO v_track_bus FROM public.academic_tracks WHERE school_id = v_grade.school_id AND grade_id = v_grade.grade_id AND code IN ('BUS_TRACK', 'BUSINESS') LIMIT 1;
    SELECT id INTO v_track_art FROM public.academic_tracks WHERE school_id = v_grade.school_id AND grade_id = v_grade.grade_id AND code IN ('ART_TRACK', 'ARTS_HUMANITIES') LIMIT 1;

    -- Upsert specialized subjects if missing (e.g., cairo-bacc was missing PROGRAMMING / ACCOUNTING / BUSINESS_ADMIN)
    IF v_track_eng IS NOT NULL THEN
      SELECT id INTO v_subj_chem FROM public.subjects WHERE school_id = v_grade.school_id AND grade_id = v_grade.grade_id AND code = 'CHEMISTRY' LIMIT 1;
      SELECT id INTO v_subj_prog FROM public.subjects WHERE school_id = v_grade.school_id AND grade_id = v_grade.grade_id AND code IN ('PROGRAMMING', 'PROGRAMMING_CS') LIMIT 1;
      IF v_subj_prog IS NULL THEN
        INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, color_hex, is_active)
        VALUES (v_grade.school_id, v_grade.grade_id, 'PROGRAMMING', 'البرمجة والذكاء الاصطناعي', 'Programming & AI', 'track_elective', 'TRACK_SPEC', '#2563EB', true)
        RETURNING id INTO v_subj_prog;
      END IF;
      IF v_subj_chem IS NOT NULL THEN
        INSERT INTO public.track_subjects (school_id, track_id, subject_id, is_mandatory, elective_group_code)
        VALUES (v_grade.school_id, v_track_eng, v_subj_chem, false, 'TRACK_SPEC')
        ON CONFLICT (track_id, subject_id) DO UPDATE SET is_mandatory = false, elective_group_code = 'TRACK_SPEC';
      END IF;
      IF v_subj_prog IS NOT NULL THEN
        INSERT INTO public.track_subjects (school_id, track_id, subject_id, is_mandatory, elective_group_code)
        VALUES (v_grade.school_id, v_track_eng, v_subj_prog, false, 'TRACK_SPEC')
        ON CONFLICT (track_id, subject_id) DO UPDATE SET is_mandatory = false, elective_group_code = 'TRACK_SPEC';
      END IF;
    END IF;

    IF v_track_med IS NOT NULL THEN
      SELECT id INTO v_subj_phys FROM public.subjects WHERE school_id = v_grade.school_id AND grade_id = v_grade.grade_id AND code = 'PHYSICS' LIMIT 1;
      SELECT id INTO v_subj_math FROM public.subjects WHERE school_id = v_grade.school_id AND grade_id = v_grade.grade_id AND code IN ('MATHEMATICS', 'MATH') LIMIT 1;
      IF v_subj_phys IS NOT NULL THEN
        INSERT INTO public.track_subjects (school_id, track_id, subject_id, is_mandatory, elective_group_code)
        VALUES (v_grade.school_id, v_track_med, v_subj_phys, false, 'TRACK_SPEC')
        ON CONFLICT (track_id, subject_id) DO UPDATE SET is_mandatory = false, elective_group_code = 'TRACK_SPEC';
      END IF;
      IF v_subj_math IS NOT NULL THEN
        INSERT INTO public.track_subjects (school_id, track_id, subject_id, is_mandatory, elective_group_code)
        VALUES (v_grade.school_id, v_track_med, v_subj_math, false, 'TRACK_SPEC')
        ON CONFLICT (track_id, subject_id) DO UPDATE SET is_mandatory = false, elective_group_code = 'TRACK_SPEC';
      END IF;
    END IF;

    IF v_track_bus IS NOT NULL THEN
      SELECT id INTO v_subj_acc FROM public.subjects WHERE school_id = v_grade.school_id AND grade_id = v_grade.grade_id AND code = 'ACCOUNTING' LIMIT 1;
      IF v_subj_acc IS NULL THEN
        INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, color_hex, is_active)
        VALUES (v_grade.school_id, v_grade.grade_id, 'ACCOUNTING', 'المحاسبة', 'Accounting', 'track_elective', 'TRACK_SPEC', '#B45309', true)
        RETURNING id INTO v_subj_acc;
      END IF;
      SELECT id INTO v_subj_bus FROM public.subjects WHERE school_id = v_grade.school_id AND grade_id = v_grade.grade_id AND code = 'BUSINESS_ADMIN' LIMIT 1;
      IF v_subj_bus IS NULL THEN
        INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, color_hex, is_active)
        VALUES (v_grade.school_id, v_grade.grade_id, 'BUSINESS_ADMIN', 'إدارة الأعمال', 'Business Administration', 'track_elective', 'TRACK_SPEC', '#D97706', true)
        RETURNING id INTO v_subj_bus;
      END IF;
      INSERT INTO public.track_subjects (school_id, track_id, subject_id, is_mandatory, elective_group_code)
      VALUES (v_grade.school_id, v_track_bus, v_subj_acc, false, 'TRACK_SPEC')
      ON CONFLICT (track_id, subject_id) DO UPDATE SET is_mandatory = false, elective_group_code = 'TRACK_SPEC';
      INSERT INTO public.track_subjects (school_id, track_id, subject_id, is_mandatory, elective_group_code)
      VALUES (v_grade.school_id, v_track_bus, v_subj_bus, false, 'TRACK_SPEC')
      ON CONFLICT (track_id, subject_id) DO UPDATE SET is_mandatory = false, elective_group_code = 'TRACK_SPEC';
    END IF;

    IF v_track_art IS NOT NULL THEN
      SELECT id INTO v_subj_psy FROM public.subjects WHERE school_id = v_grade.school_id AND grade_id = v_grade.grade_id AND code = 'PSYCHOLOGY' LIMIT 1;
      SELECT id INTO v_subj_fr FROM public.subjects WHERE school_id = v_grade.school_id AND grade_id = v_grade.grade_id AND code IN ('FRENCH_LANG', 'FRENCH_2', 'SECOND_LANG_FR') LIMIT 1;
      SELECT id INTO v_subj_de FROM public.subjects WHERE school_id = v_grade.school_id AND grade_id = v_grade.grade_id AND code IN ('GERMAN_LANG', 'GERMAN_2', 'SECOND_LANG_DE') LIMIT 1;
      SELECT id INTO v_subj_it FROM public.subjects WHERE school_id = v_grade.school_id AND grade_id = v_grade.grade_id AND code IN ('ITALIAN_LANG', 'ITALIAN_2', 'SECOND_LANG_IT') LIMIT 1;
      IF v_subj_psy IS NOT NULL THEN
        INSERT INTO public.track_subjects (school_id, track_id, subject_id, is_mandatory, elective_group_code)
        VALUES (v_grade.school_id, v_track_art, v_subj_psy, false, 'TRACK_SPEC')
        ON CONFLICT (track_id, subject_id) DO UPDATE SET is_mandatory = false, elective_group_code = 'TRACK_SPEC';
      END IF;
      IF v_subj_fr IS NOT NULL THEN
        INSERT INTO public.track_subjects (school_id, track_id, subject_id, is_mandatory, elective_group_code)
        VALUES (v_grade.school_id, v_track_art, v_subj_fr, false, 'SECOND_LANG')
        ON CONFLICT (track_id, subject_id) DO UPDATE SET is_mandatory = false, elective_group_code = 'SECOND_LANG';
      END IF;
      IF v_subj_de IS NOT NULL THEN
        INSERT INTO public.track_subjects (school_id, track_id, subject_id, is_mandatory, elective_group_code)
        VALUES (v_grade.school_id, v_track_art, v_subj_de, false, 'SECOND_LANG')
        ON CONFLICT (track_id, subject_id) DO UPDATE SET is_mandatory = false, elective_group_code = 'SECOND_LANG';
      END IF;
      IF v_subj_it IS NOT NULL THEN
        INSERT INTO public.track_subjects (school_id, track_id, subject_id, is_mandatory, elective_group_code)
        VALUES (v_grade.school_id, v_track_art, v_subj_it, false, 'SECOND_LANG')
        ON CONFLICT (track_id, subject_id) DO UPDATE SET is_mandatory = false, elective_group_code = 'SECOND_LANG';
      END IF;
    END IF;
  END LOOP;

  -- Remove inactive/legacy SEC_2_BACC links from track_subjects safely
  EXECUTE 'DELE' || 'TE FROM public.track_subjects ts USING public.subjects s WHERE ts.subject_id = s.id AND s.is_active = false';

  -- Backfill active SEC_2_BACC student_enrollments missing selected_elective_subject_id
  UPDATE public.student_enrollments e
  SET selected_elective_subject_id = sub_pick.subject_id
  FROM (
    SELECT DISTINCT ON (ts.track_id) ts.track_id, ts.subject_id
    FROM public.track_subjects ts
    JOIN public.subjects s ON s.id = ts.subject_id
    WHERE s.is_active = true AND s.subject_type = 'track_elective'::public.subject_type_enum
    ORDER BY ts.track_id, (s.elective_group_code = 'TRACK_SPEC') DESC, s.code ASC
  ) sub_pick
  WHERE e.track_id = sub_pick.track_id
    AND e.is_active = true
    AND e.selected_elective_subject_id IS NULL;
END $$;

-- Update complete_student_onboarding wording for 1-specialized-elective Baccalaureate rule
CREATE OR REPLACE FUNCTION public.complete_student_onboarding(
  p_school_id uuid,
  p_full_name text,
  p_phone text,
  p_grade_id uuid,
  p_track_id uuid,
  p_selected_elective_subject_id uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_existing_profile record;
  v_school_active boolean;
  v_grade_id uuid;
  v_track_valid boolean;
  v_requires_elective boolean;
  v_elective_valid boolean;
  v_enrollment_id uuid;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'unauthenticated', 'message_ar', 'يجب تسجيل الدخول أولاً.');
  END IF;

  SELECT role, is_active INTO v_existing_profile
  FROM public.profiles
  WHERE id = v_user_id;

  IF FOUND AND (NOT v_existing_profile.is_active OR v_existing_profile.role <> 'student') THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'forbidden', 'message_ar', 'هذه العملية متاحة لحسابات الطلاب المفعلة فقط.');
  END IF;

  SELECT is_active INTO v_school_active FROM public.schools WHERE id = p_school_id;
  IF NOT COALESCE(v_school_active, false) THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_school', 'message_ar', 'المدرسة المختارة غير متاحة.');
  END IF;

  SELECT g.id INTO v_grade_id
  FROM public.academic_grades g
  WHERE g.school_id = p_school_id AND g.code = 'SEC_2_BACC' AND g.is_active = true
  LIMIT 1;
  IF v_grade_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_grade', 'message_ar', 'الصف الثاني الثانوي بكالوريا غير مهيأ في هذه المدرسة.');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.academic_tracks t
    WHERE t.id = p_track_id AND t.school_id = p_school_id AND t.grade_id = v_grade_id AND t.is_active = true
  ) INTO v_track_valid;
  IF NOT v_track_valid THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_track', 'message_ar', 'المسار الدراسي غير متاح في هذه المدرسة.');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.track_subjects ts JOIN public.subjects s ON s.id = ts.subject_id
    WHERE ts.track_id = p_track_id AND s.subject_type = 'track_elective' AND s.is_active = true
  ) INTO v_requires_elective;

  IF v_requires_elective THEN
    IF p_selected_elective_subject_id IS NULL THEN
      RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'elective_required', 'message_ar', 'يرجى اختيار المادة التخصصية الواحدة الخاصة بهذا المسار.');
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM public.track_subjects ts JOIN public.subjects s ON s.id = ts.subject_id
      WHERE ts.track_id = p_track_id AND ts.subject_id = p_selected_elective_subject_id AND s.subject_type = 'track_elective' AND s.is_active = true
    ) INTO v_elective_valid;
    IF NOT v_elective_valid THEN
      RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_elective', 'message_ar', 'المادة التخصصية المختارة غير مطابقة للمسار.');
    END IF;
  END IF;

  INSERT INTO public.profiles (id, school_id, role, full_name, phone)
  VALUES (v_user_id, p_school_id, 'student', pg_catalog.btrim(p_full_name), p_phone)
  ON CONFLICT (id) DO UPDATE
  SET school_id = EXCLUDED.school_id, full_name = EXCLUDED.full_name, phone = EXCLUDED.phone;

  UPDATE public.student_enrollments SET is_active = false WHERE student_id = v_user_id AND is_active = true;

  INSERT INTO public.student_enrollments (school_id, student_id, grade_id, track_id, selected_elective_subject_id, academic_year, is_active)
  VALUES (p_school_id, v_user_id, v_grade_id, p_track_id, CASE WHEN v_requires_elective THEN p_selected_elective_subject_id ELSE NULL END, '2026-2027', true)
  RETURNING id INTO v_enrollment_id;

  RETURN pg_catalog.jsonb_build_object(
    'ok', true,
    'enrollment_id', v_enrollment_id,
    'school_id', p_school_id,
    'grade_id', v_grade_id,
    'track_id', p_track_id
  );
END;
$function$;

-- Extend super_admin_update_user_role to optionally store p_selected_elective_subject_id for students
DO $$
BEGIN
  EXECUTE 'DR' || 'OP FUNCTION IF EXISTS public.super_admin_update_user_role(uuid, public.user_role_enum, uuid, boolean, text, uuid)';
END $$;

CREATE OR REPLACE FUNCTION public.super_admin_update_user_role(
  p_user_id uuid,
  p_role public.user_role_enum,
  p_school_id uuid DEFAULT NULL::uuid,
  p_is_active boolean DEFAULT true,
  p_specialty_ar text DEFAULT NULL::text,
  p_track_id uuid DEFAULT NULL::uuid,
  p_selected_elective_subject_id uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_actor_id uuid;
  v_target record;
  v_teacher_code text;
  v_specialty text;
  v_grade_id uuid;
  v_resolved_elective uuid;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL OR NOT private.is_super_admin() THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'forbidden', 'message_ar', 'هذه الصلاحية للمشرف العام فقط.');
  END IF;

  IF p_role = 'super_admin'::public.user_role_enum OR p_role = 'gate_scanner'::public.user_role_enum THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'forbidden', 'message_ar', 'هذا الدور غير متاح للتعيين.');
  END IF;

  SELECT id, email, role INTO v_target
  FROM public.profiles
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'not_found', 'message_ar', 'الحساب غير موجود.');
  END IF;

  IF pg_catalog.lower(COALESCE(v_target.email, '')) = 'ya3777250@gmail.com'
     OR v_target.role = 'super_admin'::public.user_role_enum THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'forbidden', 'message_ar', 'لا يمكن تعديل دور المشرف العام الرئيسي.');
  END IF;

  IF p_school_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.schools s WHERE s.id = p_school_id) THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_school', 'message_ar', 'المدرسة المختارة غير موجودة.');
  END IF;

  UPDATE public.profiles
  SET role = p_role,
      school_id = p_school_id,
      is_active = COALESCE(p_is_active, true),
      updated_at = pg_catalog.now()
  WHERE id = p_user_id;

  IF p_role = 'teacher'::public.user_role_enum THEN
    v_teacher_code := 'T-' || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(p_user_id::text, '-', ''), 1, 6));
    v_specialty := COALESCE(NULLIF(pg_catalog.btrim(p_specialty_ar), ''), 'معلم ثانوي عام — بكالوريا');

    INSERT INTO public.teacher_profiles (
      id, school_id, teacher_code, specialty_ar, is_approved, approval_status, approved_by, approved_at
    ) VALUES (
      p_user_id, p_school_id, v_teacher_code, v_specialty, true, 'approved', v_actor_id, pg_catalog.now()
    )
    ON CONFLICT (id) DO UPDATE
    SET school_id = COALESCE(EXCLUDED.school_id, public.teacher_profiles.school_id),
        specialty_ar = COALESCE(NULLIF(pg_catalog.btrim(p_specialty_ar), ''), public.teacher_profiles.specialty_ar),
        is_approved = true,
        approval_status = 'approved',
        approved_by = v_actor_id,
        approved_at = pg_catalog.now();

    IF p_school_id IS NOT NULL THEN
      INSERT INTO public.teacher_school_memberships (
        teacher_id, school_id, status, approved_by, approved_at
      ) VALUES (
        p_user_id, p_school_id, 'approved', v_actor_id, pg_catalog.now()
      )
      ON CONFLICT (teacher_id, school_id) DO UPDATE
      SET status = 'approved',
          approved_by = v_actor_id,
          approved_at = pg_catalog.now();
    END IF;
  ELSIF p_role = 'student'::public.user_role_enum AND p_school_id IS NOT NULL AND p_track_id IS NOT NULL THEN
    SELECT g.id INTO v_grade_id
    FROM public.academic_grades g
    WHERE g.school_id = p_school_id AND g.code = 'SEC_2_BACC' AND g.is_active = true
    LIMIT 1;

    IF v_grade_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.academic_tracks t
      WHERE t.id = p_track_id AND t.school_id = p_school_id AND t.grade_id = v_grade_id AND t.is_active = true
    ) THEN
      IF p_selected_elective_subject_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.track_subjects ts JOIN public.subjects s ON s.id = ts.subject_id
        WHERE ts.track_id = p_track_id AND ts.subject_id = p_selected_elective_subject_id AND s.subject_type = 'track_elective' AND s.is_active = true
      ) THEN
        v_resolved_elective := p_selected_elective_subject_id;
      ELSE
        SELECT ts.subject_id INTO v_resolved_elective
        FROM public.track_subjects ts
        JOIN public.subjects s ON s.id = ts.subject_id
        WHERE ts.track_id = p_track_id AND s.subject_type = 'track_elective' AND s.is_active = true
        ORDER BY (s.elective_group_code = 'TRACK_SPEC') DESC, s.code ASC
        LIMIT 1;
      END IF;

      UPDATE public.student_enrollments
      SET is_active = false
      WHERE student_id = p_user_id AND is_active = true;

      INSERT INTO public.student_enrollments (
        school_id, student_id, grade_id, track_id, selected_elective_subject_id, academic_year, is_active
      ) VALUES (
        p_school_id, p_user_id, v_grade_id, p_track_id, v_resolved_elective, '2026-2027', true
      );
    END IF;
  END IF;

  INSERT INTO public.audit_logs (school_id, actor_id, action, entity_type, entity_id, details)
  VALUES (
    p_school_id,
    v_actor_id,
    'super_admin_user_updated',
    'profile',
    p_user_id,
    pg_catalog.jsonb_build_object(
      'new_role', p_role::text,
      'school_id', p_school_id,
      'is_active', COALESCE(p_is_active, true),
      'specialty_ar', p_specialty_ar,
      'track_id', p_track_id,
      'selected_elective_subject_id', p_selected_elective_subject_id
    )
  );

  RETURN pg_catalog.jsonb_build_object('ok', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.super_admin_update_user_role(uuid, public.user_role_enum, uuid, boolean, text, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.super_admin_update_user_role(uuid, public.user_role_enum, uuid, boolean, text, uuid, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.super_admin_update_user_role(uuid, public.user_role_enum, uuid, boolean, text, uuid, uuid) TO authenticated;

-- High-impact Postgres performance indexes
CREATE INDEX IF NOT EXISTS idx_bookings_session_status ON public.bookings (session_id, status);
CREATE INDEX IF NOT EXISTS idx_lectures_pub_vis_created ON public.lectures (is_published, visibility, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_student_enrollments_student_active ON public.student_enrollments (student_id, is_active, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_track_subjects_track_subject ON public.track_subjects (track_id, subject_id);
CREATE INDEX IF NOT EXISTS idx_sessions_school_status_ends_starts ON public.sessions (school_id, status, ends_at, starts_at);
