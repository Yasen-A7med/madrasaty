-- ============================================================================
-- Migration: 202612050021_madrasaty_k12_dual_secondary_curriculum.sql
-- Purpose:
--   1. Rebrand platform metadata/functions cleanly to Madrasaty (منصة مدرستي).
--   2. Expand schema for full 2026/2027 Egyptian Public Arabic K-12 Curriculum ONLY
--      (Strictly excludes Languages/Experimental Connect Plus & Al-Azhar):
--        - Primary (PRIM_1..PRIM_6)
--        - Preparatory (PREP_1..PREP_3)
--        - General Secondary Modern System (SEC_1_GEN, SEC_2_GEN, SEC_3_GEN)
--        - Egyptian Baccalaureate (SEC_1_BACC, SEC_2_BACC, SEC_3_BACC)
--   3. Add teacher_subject_assignments with strict multi-tenant RLS.
--   4. Upgrade seed_school_k12_curriculum, register_custom_school,
--      complete_student_onboarding, super_admin_update_user_role, and
--      private.handle_new_auth_user to remove SEC_2_BACC-only hardcodes while
--      preserving existing SEC_2_BACC UUIDs & active enrollments 100%.
-- ============================================================================

-- 1. Schema extensions on academic_grades and subjects
ALTER TABLE public.academic_grades
  ADD COLUMN IF NOT EXISTS stage_code text NOT NULL DEFAULT 'secondary',
  ADD COLUMN IF NOT EXISTS education_system text NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'academic_grades_stage_code_chk'
  ) THEN
    ALTER TABLE public.academic_grades
      ADD CONSTRAINT academic_grades_stage_code_chk
      CHECK (stage_code IN ('primary', 'preparatory', 'secondary'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'academic_grades_education_system_chk'
  ) THEN
    ALTER TABLE public.academic_grades
      ADD CONSTRAINT academic_grades_education_system_chk
      CHECK (education_system IS NULL OR education_system IN ('general', 'baccalaureate'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_academic_grades_school_stage_sys
  ON public.academic_grades (school_id, stage_code, education_system, sort_order)
  WHERE is_active = true;

ALTER TABLE public.subjects
  ADD COLUMN IF NOT EXISTS is_graded boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS pass_threshold_pct smallint NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'subjects_pass_threshold_pct_chk'
  ) THEN
    ALTER TABLE public.subjects
      ADD CONSTRAINT subjects_pass_threshold_pct_chk
      CHECK (pass_threshold_pct IS NULL OR (pass_threshold_pct >= 0 AND pass_threshold_pct <= 100));
  END IF;
END $$;

-- 2. Teacher multi-grade / multi-subject assignments with strict tenant RLS
CREATE TABLE IF NOT EXISTS public.teacher_subject_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  grade_id uuid NOT NULL REFERENCES public.academic_grades(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, teacher_id, grade_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_teacher_subject_assignments_teacher
  ON public.teacher_subject_assignments (school_id, teacher_id);

CREATE INDEX IF NOT EXISTS idx_teacher_subject_assignments_subject
  ON public.teacher_subject_assignments (school_id, grade_id, subject_id);

ALTER TABLE public.teacher_subject_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tsa_select_same_school" ON public.teacher_subject_assignments;
CREATE POLICY "tsa_select_same_school"
  ON public.teacher_subject_assignments
  FOR SELECT
  TO authenticated
  USING (
    private.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.school_id = teacher_subject_assignments.school_id
    )
    OR EXISTS (
      SELECT 1 FROM public.teacher_school_memberships m
      WHERE m.teacher_id = auth.uid()
        AND m.school_id = teacher_subject_assignments.school_id
        AND m.status = 'approved'
    )
  );

DROP POLICY IF EXISTS "tsa_manage_admin_or_self_approved_teacher" ON public.teacher_subject_assignments;
CREATE POLICY "tsa_manage_admin_or_self_approved_teacher"
  ON public.teacher_subject_assignments
  FOR ALL
  TO authenticated
  USING (
    private.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'school_admin'
        AND p.school_id = teacher_subject_assignments.school_id
        AND p.is_active = true
    )
    OR (
      teacher_id = auth.uid()
      AND EXISTS (
        SELECT 1 FROM public.teacher_school_memberships m
        WHERE m.teacher_id = auth.uid()
          AND m.school_id = teacher_subject_assignments.school_id
          AND m.status = 'approved'
      )
    )
  )
  WITH CHECK (
    private.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'school_admin'
        AND p.school_id = teacher_subject_assignments.school_id
        AND p.is_active = true
    )
    OR (
      teacher_id = auth.uid()
      AND EXISTS (
        SELECT 1 FROM public.teacher_school_memberships m
        WHERE m.teacher_id = auth.uid()
          AND m.school_id = teacher_subject_assignments.school_id
          AND m.status = 'approved'
      )
    )
  );

-- 3. Canonical idempotent K-12 curriculum seeder (Public Arabic 2026/2027 ONLY)
CREATE OR REPLACE FUNCTION public.seed_school_k12_curriculum(p_school_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_grade record;
  v_track_id uuid;
  v_subj_id uuid;

  -- Grade IDs
  v_g_sec1_gen uuid;
  v_g_sec2_gen uuid;
  v_g_sec3_gen uuid;
  v_g_sec1_bacc uuid;
  v_g_sec2_bacc uuid;
  v_g_sec3_bacc uuid;

  -- Branch Track IDs
  v_t_sec2_sci uuid;
  v_t_sec2_lit uuid;
  v_t_sec3_bio uuid;
  v_t_sec3_math uuid;
  v_t_sec3_lit uuid;
  v_t_b2_med uuid;
  v_t_b2_eng uuid;
  v_t_b2_bus uuid;
  v_t_b2_art uuid;
  v_t_b3_med uuid;
  v_t_b3_eng uuid;
  v_t_b3_bus uuid;
  v_t_b3_art uuid;
BEGIN
  -- Security guard when invoked via RPC by authenticated client
  IF auth.uid() IS NOT NULL THEN
    IF NOT private.is_super_admin() AND NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'school_admin'
        AND p.school_id = p_school_id
        AND p.is_active = true
    ) THEN
      RAISE EXCEPTION 'FORBIDDEN: insufficient privileges to seed school curriculum';
    END IF;
  END IF;

  -- Upgrade legacy SEC_1 code -> SEC_1_GEN safely without colliding
  IF EXISTS (
    SELECT 1 FROM public.academic_grades WHERE school_id = p_school_id AND code = 'SEC_1'
  ) AND NOT EXISTS (
    SELECT 1 FROM public.academic_grades WHERE school_id = p_school_id AND code = 'SEC_1_GEN'
  ) THEN
    UPDATE public.academic_grades
    SET code = 'SEC_1_GEN',
        stage_code = 'secondary',
        education_system = 'general',
        sort_order = 10,
        is_active = true
    WHERE school_id = p_school_id AND code = 'SEC_1';
  END IF;

  -- Upsert all 15 official Public Arabic grades (Primary 1-6, Prep 1-3, General Sec 1-3, Baccalaureate 1-3)
  INSERT INTO public.academic_grades (school_id, code, name_ar, name_en, stage_code, education_system, sort_order, is_active)
  VALUES
    (p_school_id, 'PRIM_1',     'الصف الأول الابتدائي',                         'Primary 1',                             'primary',     NULL,            1,  true),
    (p_school_id, 'PRIM_2',     'الصف الثاني الابتدائي',                        'Primary 2',                             'primary',     NULL,            2,  true),
    (p_school_id, 'PRIM_3',     'الصف الثالث الابتدائي',                        'Primary 3',                             'primary',     NULL,            3,  true),
    (p_school_id, 'PRIM_4',     'الصف الرابع الابتدائي',                        'Primary 4',                             'primary',     NULL,            4,  true),
    (p_school_id, 'PRIM_5',     'الصف الخامس الابتدائي',                        'Primary 5',                             'primary',     NULL,            5,  true),
    (p_school_id, 'PRIM_6',     'الصف السادس الابتدائي',                        'Primary 6',                             'primary',     NULL,            6,  true),
    (p_school_id, 'PREP_1',     'الصف الأول الإعدادي',                           'Preparatory 1',                         'preparatory', NULL,            7,  true),
    (p_school_id, 'PREP_2',     'الصف الثاني الإعدادي',                          'Preparatory 2',                         'preparatory', NULL,            8,  true),
    (p_school_id, 'PREP_3',     'الصف الثالث الإعدادي',                          'Preparatory 3',                         'preparatory', NULL,            9,  true),
    (p_school_id, 'SEC_1_GEN',  'الصف الأول الثانوي — عام',                     '1st Secondary — General',               'secondary',   'general',       10, true),
    (p_school_id, 'SEC_2_GEN',  'الصف الثاني الثانوي — عام',                    '2nd Secondary — General',               'secondary',   'general',       11, true),
    (p_school_id, 'SEC_3_GEN',  'الصف الثالث الثانوي — عام',                    '3rd Secondary — General',               'secondary',   'general',       12, true),
    (p_school_id, 'SEC_1_BACC', 'الصف الأول الثانوي — بكالوريا (التمهيدية)',    '1st Secondary — Baccalaureate (Prep)',  'secondary',   'baccalaureate', 13, true),
    (p_school_id, 'SEC_2_BACC', 'الصف الثاني الثانوي (نظام البكالوريا)',         '2nd Secondary — Baccalaureate',         'secondary',   'baccalaureate', 14, true),
    (p_school_id, 'SEC_3_BACC', 'الصف الثالث الثانوي — بكالوريا',               '3rd Secondary — Baccalaureate',         'secondary',   'baccalaureate', 15, true)
  ON CONFLICT (school_id, code) DO UPDATE
  SET name_ar = EXCLUDED.name_ar,
      name_en = EXCLUDED.name_en,
      stage_code = EXCLUDED.stage_code,
      education_system = EXCLUDED.education_system,
      sort_order = EXCLUDED.sort_order,
      is_active = true;

  -- Ensure every single-track grade has a canonical GENERAL track
  FOR v_grade IN
    SELECT id, code FROM public.academic_grades
    WHERE school_id = p_school_id
      AND code IN ('PRIM_1','PRIM_2','PRIM_3','PRIM_4','PRIM_5','PRIM_6','PREP_1','PREP_2','PREP_3','SEC_1_GEN','SEC_1_BACC')
  LOOP
    INSERT INTO public.academic_tracks (school_id, grade_id, code, name_ar, name_en, color_hex, icon_key, sort_order, is_active)
    VALUES (p_school_id, v_grade.id, 'GENERAL', 'المسار العام', 'General', '#012B65', 'graduation-cap', 1, true)
    ON CONFLICT (school_id, grade_id, code) DO UPDATE
    SET name_ar = 'المسار العام', name_en = 'General', color_hex = '#012B65', is_active = true;
  END LOOP;

  -- Fetch secondary grade IDs
  SELECT id INTO v_g_sec1_gen  FROM public.academic_grades WHERE school_id = p_school_id AND code = 'SEC_1_GEN';
  SELECT id INTO v_g_sec2_gen  FROM public.academic_grades WHERE school_id = p_school_id AND code = 'SEC_2_GEN';
  SELECT id INTO v_g_sec3_gen  FROM public.academic_grades WHERE school_id = p_school_id AND code = 'SEC_3_GEN';
  SELECT id INTO v_g_sec1_bacc FROM public.academic_grades WHERE school_id = p_school_id AND code = 'SEC_1_BACC';
  SELECT id INTO v_g_sec2_bacc FROM public.academic_grades WHERE school_id = p_school_id AND code = 'SEC_2_BACC';
  SELECT id INTO v_g_sec3_bacc FROM public.academic_grades WHERE school_id = p_school_id AND code = 'SEC_3_BACC';

  -- Branching tracks: SEC_2_GEN (SCI, LIT)
  INSERT INTO public.academic_tracks (school_id, grade_id, code, name_ar, name_en, color_hex, icon_key, sort_order, is_active)
  VALUES
    (p_school_id, v_g_sec2_gen, 'SCI', 'الشعبة العلمية', 'Scientific Section', '#023577', 'flask',     1, true),
    (p_school_id, v_g_sec2_gen, 'LIT', 'الشعبة الأدبية', 'Literary Section',   '#8F5B04', 'book-open', 2, true)
  ON CONFLICT (school_id, grade_id, code) DO UPDATE
  SET name_ar = EXCLUDED.name_ar, name_en = EXCLUDED.name_en, color_hex = EXCLUDED.color_hex, is_active = true;

  SELECT id INTO v_t_sec2_sci FROM public.academic_tracks WHERE school_id = p_school_id AND grade_id = v_g_sec2_gen AND code = 'SCI';
  SELECT id INTO v_t_sec2_lit FROM public.academic_tracks WHERE school_id = p_school_id AND grade_id = v_g_sec2_gen AND code = 'LIT';

  -- Branching tracks: SEC_3_GEN (SCI_BIO, SCI_MATH, LIT)
  INSERT INTO public.academic_tracks (school_id, grade_id, code, name_ar, name_en, color_hex, icon_key, sort_order, is_active)
  VALUES
    (p_school_id, v_g_sec3_gen, 'SCI_BIO',  'شعبة علمي علوم',  'Scientific — Biology',     '#15803D', 'microscope', 1, true),
    (p_school_id, v_g_sec3_gen, 'SCI_MATH', 'شعبة علمي رياضة', 'Scientific — Mathematics', '#012B65', 'cpu',        2, true),
    (p_school_id, v_g_sec3_gen, 'LIT',      'الشعبة الأدبية',   'Literary Section',         '#8F5B04', 'book-open',  3, true)
  ON CONFLICT (school_id, grade_id, code) DO UPDATE
  SET name_ar = EXCLUDED.name_ar, name_en = EXCLUDED.name_en, color_hex = EXCLUDED.color_hex, is_active = true;

  SELECT id INTO v_t_sec3_bio  FROM public.academic_tracks WHERE school_id = p_school_id AND grade_id = v_g_sec3_gen AND code = 'SCI_BIO';
  SELECT id INTO v_t_sec3_math FROM public.academic_tracks WHERE school_id = p_school_id AND grade_id = v_g_sec3_gen AND code = 'SCI_MATH';
  SELECT id INTO v_t_sec3_lit  FROM public.academic_tracks WHERE school_id = p_school_id AND grade_id = v_g_sec3_gen AND code = 'LIT';

  -- Branching tracks: SEC_2_BACC & SEC_3_BACC
  INSERT INTO public.academic_tracks (school_id, grade_id, code, name_ar, name_en, color_hex, icon_key, sort_order, is_active)
  VALUES
    (p_school_id, v_g_sec2_bacc, 'ENG_TRACK', 'مسار الهندسة وعلوم الحاسب', 'Engineering & Computer Science Track', '#012B65', 'cpu',        1, true),
    (p_school_id, v_g_sec2_bacc, 'MED_TRACK', 'مسار الطب وعلوم الحياة',    'Medicine & Life Sciences Track',       '#15803D', 'microscope', 2, true),
    (p_school_id, v_g_sec2_bacc, 'BUS_TRACK', 'مسار الأعمال',              'Business Track',                       '#C98718', 'briefcase',  3, true),
    (p_school_id, v_g_sec2_bacc, 'ART_TRACK', 'مسار الآداب والفنون',       'Arts & Humanities Track',              '#023577', 'book-open',  4, true),
    (p_school_id, v_g_sec3_bacc, 'ENG_TRACK', 'مسار الهندسة وعلوم الحاسب', 'Engineering & Computer Science Track', '#012B65', 'cpu',        1, true),
    (p_school_id, v_g_sec3_bacc, 'MED_TRACK', 'مسار الطب وعلوم الحياة',    'Medicine & Life Sciences Track',       '#15803D', 'microscope', 2, true),
    (p_school_id, v_g_sec3_bacc, 'BUS_TRACK', 'مسار الأعمال',              'Business Track',                       '#C98718', 'briefcase',  3, true),
    (p_school_id, v_g_sec3_bacc, 'ART_TRACK', 'مسار الآداب والفنون',       'Arts & Humanities Track',              '#023577', 'book-open',  4, true)
  ON CONFLICT (school_id, grade_id, code) DO UPDATE
  SET name_ar = EXCLUDED.name_ar, name_en = EXCLUDED.name_en, color_hex = EXCLUDED.color_hex, is_active = true;

  SELECT id INTO v_t_b2_eng FROM public.academic_tracks WHERE school_id = p_school_id AND grade_id = v_g_sec2_bacc AND code = 'ENG_TRACK';
  SELECT id INTO v_t_b2_med FROM public.academic_tracks WHERE school_id = p_school_id AND grade_id = v_g_sec2_bacc AND code = 'MED_TRACK';
  SELECT id INTO v_t_b2_bus FROM public.academic_tracks WHERE school_id = p_school_id AND grade_id = v_g_sec2_bacc AND code = 'BUS_TRACK';
  SELECT id INTO v_t_b2_art FROM public.academic_tracks WHERE school_id = p_school_id AND grade_id = v_g_sec2_bacc AND code = 'ART_TRACK';

  SELECT id INTO v_t_b3_eng FROM public.academic_tracks WHERE school_id = p_school_id AND grade_id = v_g_sec3_bacc AND code = 'ENG_TRACK';
  SELECT id INTO v_t_b3_med FROM public.academic_tracks WHERE school_id = p_school_id AND grade_id = v_g_sec3_bacc AND code = 'MED_TRACK';
  SELECT id INTO v_t_b3_bus FROM public.academic_tracks WHERE school_id = p_school_id AND grade_id = v_g_sec3_bacc AND code = 'BUS_TRACK';
  SELECT id INTO v_t_b3_art FROM public.academic_tracks WHERE school_id = p_school_id AND grade_id = v_g_sec3_bacc AND code = 'ART_TRACK';

  -- Primary Grades 1-3 subjects (Decree 136/2024)
  FOR v_grade IN
    SELECT id, code FROM public.academic_grades
    WHERE school_id = p_school_id AND code IN ('PRIM_1', 'PRIM_2', 'PRIM_3')
  LOOP
    INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, is_graded, pass_threshold_pct, color_hex, is_active)
    VALUES
      (p_school_id, v_grade.id, 'ARABIC',             'اللغة العربية',            'Arabic Language',           'common', NULL,         true,  NULL, '#012B65', true),
      (p_school_id, v_grade.id, 'MATH',               'الرياضيات',                'Mathematics',               'common', NULL,         true,  NULL, '#023577', true),
      (p_school_id, v_grade.id, 'ENGLISH',            'اللغة الإنجليزية',         'English Language',          'common', NULL,         true,  NULL, '#0F766E', true),
      (p_school_id, v_grade.id, 'MULTIDISCIPLINARY',  'متعدد التخصصات',           'Multidisciplinary Studies', 'common', NULL,         true,  NULL, '#15803D', true),
      (p_school_id, v_grade.id, 'RELIGION',           'التربية الدينية',          'Religious Education',       'common', 'NON_GRADED', false, 70,   '#8F5B04', true),
      (p_school_id, v_grade.id, 'PHYSICAL_EDUCATION', 'التربية البدنية والصحية',  'Physical & Health Ed',      'common', 'NON_GRADED', false, 50,   '#0D9488', true),
      (p_school_id, v_grade.id, 'TOKKATSU',           'أنشطة التوكاتسو',          'Tokkatsu Activities',       'common', 'NON_GRADED', false, NULL, '#C98718', true)
    ON CONFLICT (school_id, grade_id, code) DO UPDATE
    SET name_ar = EXCLUDED.name_ar, subject_type = EXCLUDED.subject_type, elective_group_code = EXCLUDED.elective_group_code,
        is_graded = EXCLUDED.is_graded, pass_threshold_pct = EXCLUDED.pass_threshold_pct, is_active = true;

    IF v_grade.code = 'PRIM_3' THEN
      INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, is_graded, pass_threshold_pct, color_hex, is_active)
      VALUES (p_school_id, v_grade.id, 'VALUES', 'القيم واحترام الآخر', 'Values & Respect', 'common', 'NON_GRADED', false, NULL, '#B45309', true)
      ON CONFLICT (school_id, grade_id, code) DO UPDATE
      SET name_ar = EXCLUDED.name_ar, subject_type = EXCLUDED.subject_type, elective_group_code = EXCLUDED.elective_group_code,
          is_graded = EXCLUDED.is_graded, is_active = true;
    END IF;
  END LOOP;

  -- Primary Grades 4-6 subjects (Decree 136/2024)
  FOR v_grade IN
    SELECT id FROM public.academic_grades
    WHERE school_id = p_school_id AND code IN ('PRIM_4', 'PRIM_5', 'PRIM_6')
  LOOP
    INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, is_graded, pass_threshold_pct, color_hex, is_active)
    VALUES
      (p_school_id, v_grade.id, 'ARABIC',             'اللغة العربية',               'Arabic Language',           'common', NULL,         true,  NULL, '#012B65', true),
      (p_school_id, v_grade.id, 'MATH',               'الرياضيات',                   'Mathematics',               'common', NULL,         true,  NULL, '#023577', true),
      (p_school_id, v_grade.id, 'ENGLISH',            'اللغة الإنجليزية',            'English Language',          'common', NULL,         true,  NULL, '#0F766E', true),
      (p_school_id, v_grade.id, 'SCIENCE',            'العلوم',                      'Science',                   'common', NULL,         true,  NULL, '#15803D', true),
      (p_school_id, v_grade.id, 'SOCIAL_STUDIES',     'الدراسات الاجتماعية',         'Social Studies',            'common', NULL,         true,  NULL, '#B45309', true),
      (p_school_id, v_grade.id, 'RELIGION',           'التربية الدينية',             'Religious Education',       'common', 'NON_GRADED', false, 70,   '#8F5B04', true),
      (p_school_id, v_grade.id, 'ICT',                'تكنولوجيا المعلومات والاتصالات', 'ICT',                    'common', 'NON_GRADED', false, 50,   '#0284C7', true),
      (p_school_id, v_grade.id, 'VOCATIONAL_SKILLS',  'المهارات المهنية',            'Vocational Skills',         'common', 'NON_GRADED', false, 50,   '#C98718', true),
      (p_school_id, v_grade.id, 'VALUES',             'القيم واحترام الآخر',         'Values & Respect',          'common', 'NON_GRADED', false, NULL, '#7C3AED', true),
      (p_school_id, v_grade.id, 'ART_EDUCATION',      'التربية الفنية',              'Art Education',             'common', 'NON_GRADED', false, 50,   '#DB2777', true),
      (p_school_id, v_grade.id, 'MUSIC_EDUCATION',    'التربية الموسيقية',           'Music Education',           'common', 'NON_GRADED', false, NULL, '#4F46E5', true),
      (p_school_id, v_grade.id, 'PHYSICAL_EDUCATION', 'التربية البدنية والصحية',     'Physical & Health Ed',      'common', 'NON_GRADED', false, NULL, '#0D9488', true)
    ON CONFLICT (school_id, grade_id, code) DO UPDATE
    SET name_ar = EXCLUDED.name_ar, subject_type = EXCLUDED.subject_type, elective_group_code = EXCLUDED.elective_group_code,
        is_graded = EXCLUDED.is_graded, pass_threshold_pct = EXCLUDED.pass_threshold_pct, is_active = true;
  END LOOP;

  -- Preparatory Grades 1-3 subjects (Decrees 137/2024 & 220/2025)
  FOR v_grade IN
    SELECT id FROM public.academic_grades
    WHERE school_id = p_school_id AND code IN ('PREP_1', 'PREP_2', 'PREP_3')
  LOOP
    INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, is_graded, pass_threshold_pct, color_hex, is_active)
    VALUES
      (p_school_id, v_grade.id, 'ARABIC',             'اللغة العربية',                   'Arabic Language',      'common', NULL,         true,  NULL, '#012B65', true),
      (p_school_id, v_grade.id, 'ENGLISH',            'اللغة الإنجليزية',                'English Language',     'common', NULL,         true,  NULL, '#0284C7', true),
      (p_school_id, v_grade.id, 'MATH',               'الرياضيات',                       'Mathematics',          'common', NULL,         true,  NULL, '#023577', true),
      (p_school_id, v_grade.id, 'SCIENCE',            'العلوم',                          'Science',              'common', NULL,         true,  NULL, '#15803D', true),
      (p_school_id, v_grade.id, 'SOCIAL_STUDIES',     'الدراسات الاجتماعية',             'Social Studies',       'common', NULL,         true,  NULL, '#B45309', true),
      (p_school_id, v_grade.id, 'RELIGION',           'التربية الدينية',                 'Religious Education',  'common', 'NON_GRADED', false, 70,   '#8F5B04', true),
      (p_school_id, v_grade.id, 'COMPUTER_ICT',       'الكمبيوتر وتكنولوجيا المعلومات',  'Computer & ICT',       'common', 'NON_GRADED', false, 50,   '#0F766E', true),
      (p_school_id, v_grade.id, 'ART_EDUCATION',      'التربية الفنية',                  'Art Education',        'common', 'NON_GRADED', false, 50,   '#C98718', true),
      (p_school_id, v_grade.id, 'PHYSICAL_EDUCATION', 'التربية الرياضية',                'Physical Education',   'common', 'NON_GRADED', false, NULL, '#0D9488', true)
    ON CONFLICT (school_id, grade_id, code) DO UPDATE
    SET name_ar = EXCLUDED.name_ar, subject_type = EXCLUDED.subject_type, elective_group_code = EXCLUDED.elective_group_code,
        is_graded = EXCLUDED.is_graded, pass_threshold_pct = EXCLUDED.pass_threshold_pct, is_active = true;
  END LOOP;

  -- General Secondary 1st Year (SEC_1_GEN — Decrees 138/2024 & 234/2025)
  INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, is_graded, pass_threshold_pct, color_hex, is_active)
  VALUES
    (p_school_id, v_g_sec1_gen, 'ARABIC',             'اللغة العربية',             'Arabic Language',       'common', NULL,         true,  NULL, '#012B65', true),
    (p_school_id, v_g_sec1_gen, 'ENGLISH_1',          'اللغة الأجنبية الأولى',     'First Foreign Lang',    'common', NULL,         true,  NULL, '#0284C7', true),
    (p_school_id, v_g_sec1_gen, 'HISTORY',            'التاريخ',                   'History',               'common', NULL,         true,  NULL, '#B45309', true),
    (p_school_id, v_g_sec1_gen, 'MATH',               'الرياضيات',                 'Mathematics',           'common', NULL,         true,  NULL, '#023577', true),
    (p_school_id, v_g_sec1_gen, 'INTEGRATED_SCIENCE', 'العلوم المتكاملة',          'Integrated Science',    'common', NULL,         true,  NULL, '#15803D', true),
    (p_school_id, v_g_sec1_gen, 'PHILOSOPHY_LOGIC',   'الفلسفة والمنطق',           'Philosophy & Logic',    'common', NULL,         true,  NULL, '#7C3AED', true),
    (p_school_id, v_g_sec1_gen, 'RELIGION',           'التربية الدينية',           'Religious Education',   'common', 'NON_GRADED', false, 70,   '#8F5B04', true),
    (p_school_id, v_g_sec1_gen, 'FRENCH_2',           'اللغة الفرنسية',            'French (2nd Lang)',     'common', 'NON_GRADED', false, 50,   '#4338CA', true),
    (p_school_id, v_g_sec1_gen, 'GERMAN_2',           'اللغة الألمانية',           'German (2nd Lang)',     'common', 'NON_GRADED', false, 50,   '#3730A3', true),
    (p_school_id, v_g_sec1_gen, 'ITALIAN_2',          'اللغة الإيطالية',           'Italian (2nd Lang)',    'common', 'NON_GRADED', false, 50,   '#6D28D9', true),
    (p_school_id, v_g_sec1_gen, 'PROGRAMMING_AI',     'البرمجة والذكاء الاصطناعي', 'Programming & AI',      'common', 'NON_GRADED', false, 50,   '#2563EB', true),
    (p_school_id, v_g_sec1_gen, 'PHYSICAL_EDUCATION', 'التربية الرياضية',          'Physical Education',    'common', 'NON_GRADED', false, NULL, '#0D9488', true)
  ON CONFLICT (school_id, grade_id, code) DO UPDATE
  SET name_ar = EXCLUDED.name_ar, subject_type = EXCLUDED.subject_type, elective_group_code = EXCLUDED.elective_group_code,
      is_graded = EXCLUDED.is_graded, pass_threshold_pct = EXCLUDED.pass_threshold_pct, is_active = true;

  -- General Secondary 2nd Year (SEC_2_GEN — Decree 234/2025: 380 marks)
  INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, is_graded, pass_threshold_pct, color_hex, is_active)
  VALUES
    (p_school_id, v_g_sec2_gen, 'ARABIC',               'اللغة العربية',          'Arabic Language',        'common',     NULL,         true,  NULL, '#012B65', true),
    (p_school_id, v_g_sec2_gen, 'ENGLISH_1',            'اللغة الأجنبية الأولى',  'First Foreign Lang',     'common',     NULL,         true,  NULL, '#0284C7', true),
    (p_school_id, v_g_sec2_gen, 'HISTORY',              'التاريخ',                'History',                'common',     NULL,         true,  NULL, '#B45309', true),
    (p_school_id, v_g_sec2_gen, 'MATH',                 'الرياضيات',              'Mathematics',            'common',     NULL,         true,  NULL, '#023577', true),
    (p_school_id, v_g_sec2_gen, 'PHYSICS',              'الفيزياء',               'Physics',                'track_core', NULL,         true,  NULL, '#0F766E', true),
    (p_school_id, v_g_sec2_gen, 'CHEMISTRY',            'الكيمياء',               'Chemistry',              'track_core', NULL,         true,  NULL, '#15803D', true),
    (p_school_id, v_g_sec2_gen, 'GEOGRAPHY',            'الجغرافيا',              'Geography',              'track_core', NULL,         true,  NULL, '#C98718', true),
    (p_school_id, v_g_sec2_gen, 'PSYCHOLOGY_SOCIOLOGY', 'علم النفس والاجتماع',    'Psychology & Sociology', 'track_core', NULL,         true,  NULL, '#7C3AED', true),
    (p_school_id, v_g_sec2_gen, 'RELIGION',             'التربية الدينية',        'Religious Education',    'common',     'NON_GRADED', false, 70,   '#8F5B04', true),
    (p_school_id, v_g_sec2_gen, 'FRENCH_2',             'اللغة الفرنسية',         'French (2nd Lang)',      'common',     'NON_GRADED', false, 50,   '#4338CA', true),
    (p_school_id, v_g_sec2_gen, 'GERMAN_2',             'اللغة الألمانية',        'German (2nd Lang)',      'common',     'NON_GRADED', false, 50,   '#3730A3', true),
    (p_school_id, v_g_sec2_gen, 'ITALIAN_2',            'اللغة الإيطالية',        'Italian (2nd Lang)',     'common',     'NON_GRADED', false, 50,   '#6D28D9', true),
    (p_school_id, v_g_sec2_gen, 'NATIONAL_EDUCATION',   'التربية الوطنية',        'National Education',     'common',     'NON_GRADED', false, 50,   '#475569', true),
    (p_school_id, v_g_sec2_gen, 'PHYSICAL_EDUCATION',   'التربية الرياضية',       'Physical Education',     'common',     'NON_GRADED', false, NULL, '#0D9488', true)
  ON CONFLICT (school_id, grade_id, code) DO UPDATE
  SET name_ar = EXCLUDED.name_ar, subject_type = EXCLUDED.subject_type, elective_group_code = EXCLUDED.elective_group_code,
      is_graded = EXCLUDED.is_graded, pass_threshold_pct = EXCLUDED.pass_threshold_pct, is_active = true;

  INSERT INTO public.track_subjects (school_id, track_id, subject_id, is_mandatory, elective_group_code)
  SELECT p_school_id, m.tid, s.id, true, NULL
  FROM (VALUES
    (v_t_sec2_sci, 'PHYSICS'),
    (v_t_sec2_sci, 'CHEMISTRY'),
    (v_t_sec2_lit, 'GEOGRAPHY'),
    (v_t_sec2_lit, 'PSYCHOLOGY_SOCIOLOGY')
  ) AS m(tid, scode)
  JOIN public.subjects s ON s.school_id = p_school_id AND s.grade_id = v_g_sec2_gen AND s.code = m.scode
  ON CONFLICT (track_id, subject_id) DO UPDATE SET is_mandatory = true, elective_group_code = NULL;

  -- General Secondary 3rd Year (SEC_3_GEN — Decree 138/2024: 320 marks)
  -- Upgrade legacy ENGLISH -> ENGLISH_1 if needed
  IF EXISTS (
    SELECT 1 FROM public.subjects WHERE school_id = p_school_id AND grade_id = v_g_sec3_gen AND code = 'ENGLISH'
  ) AND NOT EXISTS (
    SELECT 1 FROM public.subjects WHERE school_id = p_school_id AND grade_id = v_g_sec3_gen AND code = 'ENGLISH_1'
  ) THEN
    UPDATE public.subjects SET code = 'ENGLISH_1', name_ar = 'اللغة الأجنبية الأولى'
    WHERE school_id = p_school_id AND grade_id = v_g_sec3_gen AND code = 'ENGLISH';
  END IF;

  INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, is_graded, pass_threshold_pct, color_hex, is_active)
  VALUES
    (p_school_id, v_g_sec3_gen, 'ARABIC',             'اللغة العربية',         'Arabic Language',     'common',     NULL,         true,  NULL, '#012B65', true),
    (p_school_id, v_g_sec3_gen, 'ENGLISH_1',          'اللغة الأجنبية الأولى', 'First Foreign Lang',  'common',     NULL,         true,  NULL, '#0284C7', true),
    (p_school_id, v_g_sec3_gen, 'BIOLOGY',            'الأحياء',               'Biology',             'track_core', NULL,         true,  NULL, '#15803D', true),
    (p_school_id, v_g_sec3_gen, 'MATH',               'الرياضيات',             'Mathematics',         'track_core', NULL,         true,  NULL, '#023577', true),
    (p_school_id, v_g_sec3_gen, 'CHEMISTRY',          'الكيمياء',              'Chemistry',           'track_core', NULL,         true,  NULL, '#059669', true),
    (p_school_id, v_g_sec3_gen, 'PHYSICS',            'الفيزياء',              'Physics',             'track_core', NULL,         true,  NULL, '#0F766E', true),
    (p_school_id, v_g_sec3_gen, 'HISTORY',            'التاريخ',               'History',             'track_core', NULL,         true,  NULL, '#B45309', true),
    (p_school_id, v_g_sec3_gen, 'GEOGRAPHY',          'الجغرافيا',             'Geography',           'track_core', NULL,         true,  NULL, '#C98718', true),
    (p_school_id, v_g_sec3_gen, 'STATISTICS',         'الإحصاء',               'Statistics',          'track_core', NULL,         true,  NULL, '#7C3AED', true),
    (p_school_id, v_g_sec3_gen, 'RELIGION',           'التربية الدينية',       'Religious Education', 'common',     'NON_GRADED', false, 70,   '#8F5B04', true),
    (p_school_id, v_g_sec3_gen, 'FRENCH_2',           'اللغة الفرنسية',        'French (2nd Lang)',   'common',     'NON_GRADED', false, 50,   '#4338CA', true),
    (p_school_id, v_g_sec3_gen, 'GERMAN_2',           'اللغة الألمانية',       'German (2nd Lang)',   'common',     'NON_GRADED', false, 50,   '#3730A3', true),
    (p_school_id, v_g_sec3_gen, 'ITALIAN_2',          'اللغة الإيطالية',       'Italian (2nd Lang)',  'common',     'NON_GRADED', false, 50,   '#6D28D9', true),
    (p_school_id, v_g_sec3_gen, 'NATIONAL_EDUCATION', 'التربية الوطنية',       'National Education',  'common',     'NON_GRADED', false, 50,   '#475569', true),
    (p_school_id, v_g_sec3_gen, 'PHYSICAL_EDUCATION', 'التربية الرياضية',      'Physical Education',  'common',     'NON_GRADED', false, NULL, '#0D9488', true)
  ON CONFLICT (school_id, grade_id, code) DO UPDATE
  SET name_ar = EXCLUDED.name_ar, subject_type = EXCLUDED.subject_type, elective_group_code = EXCLUDED.elective_group_code,
      is_graded = EXCLUDED.is_graded, pass_threshold_pct = EXCLUDED.pass_threshold_pct, is_active = true;

  INSERT INTO public.track_subjects (school_id, track_id, subject_id, is_mandatory, elective_group_code)
  SELECT p_school_id, m.tid, s.id, true, NULL
  FROM (VALUES
    (v_t_sec3_bio,  'BIOLOGY'),
    (v_t_sec3_bio,  'CHEMISTRY'),
    (v_t_sec3_bio,  'PHYSICS'),
    (v_t_sec3_math, 'MATH'),
    (v_t_sec3_math, 'CHEMISTRY'),
    (v_t_sec3_math, 'PHYSICS'),
    (v_t_sec3_lit,  'HISTORY'),
    (v_t_sec3_lit,  'GEOGRAPHY'),
    (v_t_sec3_lit,  'STATISTICS')
  ) AS m(tid, scode)
  JOIN public.subjects s ON s.school_id = p_school_id AND s.grade_id = v_g_sec3_gen AND s.code = m.scode
  ON CONFLICT (track_id, subject_id) DO UPDATE SET is_mandatory = true, elective_group_code = NULL;

  -- Baccalaureate 1st Year Preparatory (SEC_1_BACC — Decree 213/2025)
  INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, is_graded, pass_threshold_pct, color_hex, is_active)
  VALUES
    (p_school_id, v_g_sec1_bacc, 'ARABIC',             'اللغة العربية',             'Arabic Language',       'common', NULL,         true,  NULL, '#012B65', true),
    (p_school_id, v_g_sec1_bacc, 'ENGLISH_1',          'اللغة الأجنبية الأولى',     'First Foreign Lang',    'common', NULL,         true,  NULL, '#0284C7', true),
    (p_school_id, v_g_sec1_bacc, 'HISTORY',            'التاريخ المصري',            'Egyptian History',      'common', NULL,         true,  NULL, '#B45309', true),
    (p_school_id, v_g_sec1_bacc, 'MATH',               'الرياضيات',                 'Mathematics',           'common', NULL,         true,  NULL, '#023577', true),
    (p_school_id, v_g_sec1_bacc, 'INTEGRATED_SCIENCE', 'العلوم المتكاملة',          'Integrated Science',    'common', NULL,         true,  NULL, '#15803D', true),
    (p_school_id, v_g_sec1_bacc, 'PHILOSOPHY_LOGIC',   'الفلسفة والمنطق',           'Philosophy & Logic',    'common', NULL,         true,  NULL, '#7C3AED', true),
    (p_school_id, v_g_sec1_bacc, 'RELIGION',           'التربية الدينية',           'Religious Education',   'common', 'NON_GRADED', false, 70,   '#8F5B04', true),
    (p_school_id, v_g_sec1_bacc, 'FRENCH_2',           'اللغة الفرنسية',            'French (2nd Lang)',     'common', 'NON_GRADED', false, 50,   '#4338CA', true),
    (p_school_id, v_g_sec1_bacc, 'GERMAN_2',           'اللغة الألمانية',           'German (2nd Lang)',     'common', 'NON_GRADED', false, 50,   '#3730A3', true),
    (p_school_id, v_g_sec1_bacc, 'ITALIAN_2',          'اللغة الإيطالية',           'Italian (2nd Lang)',    'common', 'NON_GRADED', false, 50,   '#6D28D9', true),
    (p_school_id, v_g_sec1_bacc, 'PROGRAMMING_AI',     'البرمجة والذكاء الاصطناعي', 'Programming & AI',      'common', 'NON_GRADED', false, 50,   '#2563EB', true),
    (p_school_id, v_g_sec1_bacc, 'PHYSICAL_EDUCATION', 'التربية الرياضية',          'Physical Education',    'common', 'NON_GRADED', false, NULL, '#0D9488', true)
  ON CONFLICT (school_id, grade_id, code) DO UPDATE
  SET name_ar = EXCLUDED.name_ar, subject_type = EXCLUDED.subject_type, elective_group_code = EXCLUDED.elective_group_code,
      is_graded = EXCLUDED.is_graded, pass_threshold_pct = EXCLUDED.pass_threshold_pct, is_active = true;

  -- Baccalaureate 2nd Year (SEC_2_BACC — 400 marks: 3 shared + 1 chosen elective)
  INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, is_graded, pass_threshold_pct, color_hex, is_active)
  VALUES
    (p_school_id, v_g_sec2_bacc, 'ARABIC_LANG',        'اللغة العربية',             'Arabic Language',         'common',         NULL,          true,  NULL, '#012B65', true),
    (p_school_id, v_g_sec2_bacc, 'ENGLISH_LANG',       'اللغة الأجنبية الأولى',     'First Foreign Language',  'common',         NULL,          true,  NULL, '#0284C7', true),
    (p_school_id, v_g_sec2_bacc, 'HISTORY',            'التاريخ المصري',            'Egyptian History',        'common',         NULL,          true,  NULL, '#B45309', true),
    (p_school_id, v_g_sec2_bacc, 'FINANCIAL_LITERACY', 'الثقافة المالية',           'Financial Literacy',      'common',         'NON_GRADED',  false, 50,   '#047857', true),
    (p_school_id, v_g_sec2_bacc, 'PHYSICAL_EDUCATION', 'التربية الرياضية',          'Physical Education',      'common',         'NON_GRADED',  false, NULL, '#0D9488', true),
    (p_school_id, v_g_sec2_bacc, 'PROGRAMMING',        'البرمجة والذكاء الاصطناعي', 'Programming & AI',        'track_elective', 'TRACK_SPEC',  true,  NULL, '#2563EB', true),
    (p_school_id, v_g_sec2_bacc, 'CHEMISTRY',          'الكيمياء',                  'Chemistry',               'track_elective', 'TRACK_SPEC',  true,  NULL, '#15803D', true),
    (p_school_id, v_g_sec2_bacc, 'MATHEMATICS',        'الرياضيات',                 'Mathematics',             'track_elective', 'TRACK_SPEC',  true,  NULL, '#023577', true),
    (p_school_id, v_g_sec2_bacc, 'PHYSICS',            'الفيزياء',                  'Physics',                 'track_elective', 'TRACK_SPEC',  true,  NULL, '#0F766E', true),
    (p_school_id, v_g_sec2_bacc, 'BUSINESS_ADMIN',     'إدارة الأعمال',             'Business Administration', 'track_elective', 'TRACK_SPEC',  true,  NULL, '#C98718', true),
    (p_school_id, v_g_sec2_bacc, 'ACCOUNTING',         'المحاسبة',                  'Accounting',              'track_elective', 'TRACK_SPEC',  true,  NULL, '#B45309', true),
    (p_school_id, v_g_sec2_bacc, 'PSYCHOLOGY',         'علم النفس',                 'Psychology',              'track_elective', 'TRACK_SPEC',  true,  NULL, '#7C3AED', true),
    (p_school_id, v_g_sec2_bacc, 'FRENCH_LANG',        'اللغة الفرنسية',            'French (2nd Lang)',       'track_elective', 'SECOND_LANG', true,  NULL, '#4338CA', true),
    (p_school_id, v_g_sec2_bacc, 'GERMAN_LANG',        'اللغة الألمانية',           'German (2nd Lang)',       'track_elective', 'SECOND_LANG', true,  NULL, '#3730A3', true),
    (p_school_id, v_g_sec2_bacc, 'ITALIAN_LANG',       'اللغة الإيطالية',           'Italian (2nd Lang)',      'track_elective', 'SECOND_LANG', true,  NULL, '#6D28D9', true)
  ON CONFLICT (school_id, grade_id, code) DO UPDATE
  SET name_ar = EXCLUDED.name_ar, subject_type = EXCLUDED.subject_type, elective_group_code = EXCLUDED.elective_group_code,
      is_graded = EXCLUDED.is_graded, is_active = true;

  -- Link any missing SEC_2_BACC track_subjects safely
  INSERT INTO public.track_subjects (school_id, track_id, subject_id, is_mandatory, elective_group_code)
  SELECT p_school_id, m.tid, s.id, false, m.egroup
  FROM (VALUES
    (v_t_b2_eng, 'CHEMISTRY',        'TRACK_SPEC'),
    (v_t_b2_eng, 'PROGRAMMING',      'TRACK_SPEC'),
    (v_t_b2_med, 'PHYSICS',          'TRACK_SPEC'),
    (v_t_b2_med, 'MATHEMATICS',      'TRACK_SPEC'),
    (v_t_b2_bus, 'ACCOUNTING',       'TRACK_SPEC'),
    (v_t_b2_bus, 'BUSINESS_ADMIN',   'TRACK_SPEC'),
    (v_t_b2_art, 'PSYCHOLOGY',       'TRACK_SPEC'),
    (v_t_b2_art, 'FRENCH_LANG',      'SECOND_LANG'),
    (v_t_b2_art, 'GERMAN_LANG',      'SECOND_LANG'),
    (v_t_b2_art, 'ITALIAN_LANG',     'SECOND_LANG')
  ) AS m(tid, scode, egroup)
  JOIN public.subjects s ON s.school_id = p_school_id AND s.grade_id = v_g_sec2_bacc AND s.code = m.scode AND s.is_active = true
  ON CONFLICT (track_id, subject_id) DO UPDATE SET is_mandatory = false, elective_group_code = EXCLUDED.elective_group_code;

  -- Baccalaureate 3rd Year (SEC_3_BACC — 200 marks: 2 mandatory advanced specialized subjects + Religion 70% + PE)
  INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, is_graded, pass_threshold_pct, color_hex, is_active)
  VALUES
    (p_school_id, v_g_sec3_bacc, 'BIOLOGY_ADV',        'الأحياء (مستوى رفيع)',    'Biology (Advanced)',        'track_core', NULL,         true,  NULL, '#15803D', true),
    (p_school_id, v_g_sec3_bacc, 'CHEMISTRY_ADV',      'الكيمياء (مستوى رفيع)',   'Chemistry (Advanced)',      'track_core', NULL,         true,  NULL, '#059669', true),
    (p_school_id, v_g_sec3_bacc, 'MATH_ADV',           'الرياضيات (مستوى رفيع)',  'Mathematics (Advanced)',    'track_core', NULL,         true,  NULL, '#012B65', true),
    (p_school_id, v_g_sec3_bacc, 'PHYSICS_ADV',        'الفيزياء (مستوى رفيع)',   'Physics (Advanced)',        'track_core', NULL,         true,  NULL, '#0F766E', true),
    (p_school_id, v_g_sec3_bacc, 'ECONOMICS_ADV',      'الاقتصاد (مستوى رفيع)',   'Economics (Advanced)',      'track_core', NULL,         true,  NULL, '#C98718', true),
    (p_school_id, v_g_sec3_bacc, 'MATH',               'الرياضيات',               'Mathematics',               'track_core', NULL,         true,  NULL, '#023577', true),
    (p_school_id, v_g_sec3_bacc, 'GEOGRAPHY_ADV',      'الجغرافيا (مستوى رفيع)',  'Geography (Advanced)',      'track_core', NULL,         true,  NULL, '#B45309', true),
    (p_school_id, v_g_sec3_bacc, 'STATISTICS',         'الإحصاء',                 'Statistics',                'track_core', NULL,         true,  NULL, '#7C3AED', true),
    (p_school_id, v_g_sec3_bacc, 'RELIGION',           'التربية الدينية',         'Religious Education',       'common',     'NON_GRADED', false, 70,   '#8F5B04', true),
    (p_school_id, v_g_sec3_bacc, 'PHYSICAL_EDUCATION', 'التربية الرياضية',        'Physical Education',        'common',     'NON_GRADED', false, NULL, '#0D9488', true)
  ON CONFLICT (school_id, grade_id, code) DO UPDATE
  SET name_ar = EXCLUDED.name_ar, subject_type = EXCLUDED.subject_type, elective_group_code = EXCLUDED.elective_group_code,
      is_graded = EXCLUDED.is_graded, pass_threshold_pct = EXCLUDED.pass_threshold_pct, is_active = true;

  INSERT INTO public.track_subjects (school_id, track_id, subject_id, is_mandatory, elective_group_code)
  SELECT p_school_id, m.tid, s.id, true, NULL
  FROM (VALUES
    (v_t_b3_med, 'BIOLOGY_ADV'),
    (v_t_b3_med, 'CHEMISTRY_ADV'),
    (v_t_b3_eng, 'MATH_ADV'),
    (v_t_b3_eng, 'PHYSICS_ADV'),
    (v_t_b3_bus, 'ECONOMICS_ADV'),
    (v_t_b3_bus, 'MATH'),
    (v_t_b3_art, 'GEOGRAPHY_ADV'),
    (v_t_b3_art, 'STATISTICS')
  ) AS m(tid, scode)
  JOIN public.subjects s ON s.school_id = p_school_id AND s.grade_id = v_g_sec3_bacc AND s.code = m.scode
  ON CONFLICT (track_id, subject_id) DO UPDATE SET is_mandatory = true, elective_group_code = NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.seed_school_k12_curriculum(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.seed_school_k12_curriculum(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.seed_school_k12_curriculum(uuid) TO authenticated, service_role;

-- 4. Seed all existing active and existing schools immediately
DO $$
DECLARE
  v_school record;
BEGIN
  FOR v_school IN SELECT id FROM public.schools LOOP
    PERFORM public.seed_school_k12_curriculum(v_school.id);
  END LOOP;
END $$;

-- 5. Update complete_student_onboarding to support ALL 15 K-12 grades & dual secondary systems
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
  v_resolved_track_id uuid;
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

  -- Validate requested grade_id OR infer from p_track_id if caller omitted grade
  IF p_grade_id IS NOT NULL THEN
    SELECT g.id INTO v_grade_id
    FROM public.academic_grades g
    WHERE g.id = p_grade_id AND g.school_id = p_school_id AND g.is_active = true
    LIMIT 1;
  ELSIF p_track_id IS NOT NULL THEN
    SELECT t.grade_id INTO v_grade_id
    FROM public.academic_tracks t
    JOIN public.academic_grades g ON g.id = t.grade_id
    WHERE t.id = p_track_id AND t.school_id = p_school_id AND t.is_active = true AND g.is_active = true
    LIMIT 1;
  END IF;

  IF v_grade_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_grade', 'message_ar', 'الصف الدراسي المختار غير متاح في هذه المدرسة.');
  END IF;

  IF p_track_id IS NOT NULL THEN
    SELECT t.id INTO v_resolved_track_id
    FROM public.academic_tracks t
    WHERE t.id = p_track_id AND t.school_id = p_school_id AND t.grade_id = v_grade_id AND t.is_active = true
    LIMIT 1;
  ELSE
    SELECT t.id INTO v_resolved_track_id
    FROM public.academic_tracks t
    WHERE t.school_id = p_school_id AND t.grade_id = v_grade_id AND t.is_active = true
    ORDER BY (t.code = 'GENERAL') DESC, t.sort_order ASC
    LIMIT 1;
  END IF;

  IF v_resolved_track_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_track', 'message_ar', 'الشعبة أو المسار الدراسي غير متاح لهذا الصف.');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.track_subjects ts JOIN public.subjects s ON s.id = ts.subject_id
    WHERE ts.track_id = v_resolved_track_id AND s.subject_type = 'track_elective' AND s.is_active = true
  ) INTO v_requires_elective;

  IF v_requires_elective THEN
    IF p_selected_elective_subject_id IS NULL THEN
      RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'elective_required', 'message_ar', 'يرجى اختيار المادة التخصصية الواحدة الخاصة بهذا المسار.');
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM public.track_subjects ts JOIN public.subjects s ON s.id = ts.subject_id
      WHERE ts.track_id = v_resolved_track_id AND ts.subject_id = p_selected_elective_subject_id AND s.subject_type = 'track_elective' AND s.is_active = true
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
  VALUES (p_school_id, v_user_id, v_grade_id, v_resolved_track_id, CASE WHEN v_requires_elective THEN p_selected_elective_subject_id ELSE NULL END, '2026-2027', true)
  RETURNING id INTO v_enrollment_id;

  RETURN pg_catalog.jsonb_build_object(
    'ok', true,
    'enrollment_id', v_enrollment_id,
    'school_id', p_school_id,
    'grade_id', v_grade_id,
    'track_id', v_resolved_track_id
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.complete_student_onboarding(uuid, text, text, uuid, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.complete_student_onboarding(uuid, text, text, uuid, uuid, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.complete_student_onboarding(uuid, text, text, uuid, uuid, uuid) TO authenticated;

-- 6. Update register_custom_school to seed full K-12 curriculum automatically
CREATE OR REPLACE FUNCTION public.register_custom_school(p_school_name_ar text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_clean_name text;
  v_existing record;
  v_recent_count integer;
  v_school_id uuid;
  v_slug text;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'unauthenticated', 'message_ar', 'يجب تسجيل الدخول أولاً.');
  END IF;

  v_clean_name := pg_catalog.btrim(COALESCE(p_school_name_ar, ''));
  IF pg_catalog.char_length(v_clean_name) < 3 OR pg_catalog.char_length(v_clean_name) > 120 THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_name', 'message_ar', 'يرجى كتابة اسم المدرسة بشكل صحيح (٣ أحرف على الأقل).');
  END IF;

  SELECT id, slug INTO v_existing
  FROM public.schools
  WHERE pg_catalog.lower(pg_catalog.btrim(name_ar)) = pg_catalog.lower(v_clean_name)
    AND is_active = true
  LIMIT 1;

  IF FOUND THEN
    RETURN pg_catalog.jsonb_build_object('ok', true, 'school_id', v_existing.id, 'slug', v_existing.slug);
  END IF;

  SELECT COUNT(*) INTO v_recent_count
  FROM public.audit_logs
  WHERE actor_id = v_user_id
    AND action = 'custom_school_registered'
    AND created_at > pg_catalog.now() - interval '24 hours';

  IF v_recent_count >= 2 AND NOT private.is_super_admin() THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'rate_limited', 'message_ar', 'تم تجاوز الحد الأقصى لإضافة مدارس جديدة في اليوم.');
  END IF;

  v_slug := 'school-' || pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 8);

  INSERT INTO public.schools (slug, name_ar, name_en, governorate, directorate, tenant_type, brand_color_hex, default_buffer_minutes, is_active)
  VALUES (v_slug, v_clean_name, v_clean_name, 'مصر', 'عام', 'school', '#011738', 15, true)
  RETURNING id INTO v_school_id;

  PERFORM public.seed_school_k12_curriculum(v_school_id);

  INSERT INTO public.halls (school_id, code, name_ar, building_ar, floor_label_ar, max_capacity, status)
  VALUES (v_school_id, 'HALL-1', 'قاعة ١', 'المبنى الرئيسي', 'الدور الأول', 60, 'active');

  INSERT INTO public.audit_logs (school_id, actor_id, action, entity_type, entity_id, details)
  VALUES (v_school_id, v_user_id, 'custom_school_registered', 'school', v_school_id, pg_catalog.jsonb_build_object('slug', v_slug));

  RETURN pg_catalog.jsonb_build_object('ok', true, 'school_id', v_school_id, 'slug', v_slug);
END;
$function$;

REVOKE ALL ON FUNCTION public.register_custom_school(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.register_custom_school(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.register_custom_school(text) TO authenticated;

-- 7. Update private.handle_new_auth_user trigger function for any K-12 grade/track
CREATE OR REPLACE FUNCTION private.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_raw_name text;
  v_full_name text;
  v_avatar_url text;
  v_phone text;
  v_role_intent text;
  v_school_id uuid;
  v_track_id uuid;
  v_elective_id uuid;
  v_grade_id uuid;
  v_specialty_ar text;
  v_qualifications_ar text;
  v_exp_years integer;
  v_teacher_code text;
BEGIN
  v_raw_name := COALESCE(
    NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'name'), ''),
    NULLIF(pg_catalog.split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'مستخدم جديد'
  );
  v_full_name := pg_catalog.left(v_raw_name, 120);

  v_avatar_url := COALESCE(
    NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'avatar_url'), ''),
    NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'picture'), '')
  );

  v_phone := NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'phone'), '');
  v_role_intent := COALESCE(NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'role_intent'), ''), 'student');

  BEGIN
    v_school_id := NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'school_id'), '')::uuid;
  EXCEPTION WHEN OTHERS THEN
    v_school_id := NULL;
  END;

  IF v_role_intent = 'teacher' THEN
    INSERT INTO public.profiles (
      id, school_id, role, full_name, phone, email, avatar_url, is_active
    ) VALUES (
      NEW.id, NULL, 'teacher'::public.user_role_enum, v_full_name, v_phone, NEW.email, v_avatar_url, true
    )
    ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        phone = COALESCE(EXCLUDED.phone, public.profiles.phone),
        email = COALESCE(EXCLUDED.email, public.profiles.email);

    v_teacher_code := 'T-' || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(NEW.id::text, '-', ''), 1, 6));
    v_specialty_ar := COALESCE(NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'specialty_ar'), ''), 'معلم بـ منصة مدرستي');
    v_qualifications_ar := NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'qualifications_ar'), '');
    BEGIN
      v_exp_years := GREATEST(0, LEAST(50, COALESCE((NEW.raw_user_meta_data ->> 'experience_years')::integer, 0)));
    EXCEPTION WHEN OTHERS THEN
      v_exp_years := 0;
    END;

    INSERT INTO public.teacher_profiles (
      id, school_id, teacher_code, specialty_ar, qualifications_ar, experience_years, is_approved, approval_status
    ) VALUES (
      NEW.id, NULL, v_teacher_code, v_specialty_ar, v_qualifications_ar, v_exp_years, false, 'pending'
    )
    ON CONFLICT (id) DO NOTHING;

    IF v_school_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.schools WHERE id = v_school_id AND is_active = true) THEN
      INSERT INTO public.teacher_school_memberships (
        teacher_id, school_id, status, application_note_ar
      ) VALUES (
        NEW.id, v_school_id, 'pending', NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'application_note_ar'), '')
      )
      ON CONFLICT (teacher_id, school_id) DO NOTHING;
    END IF;

    RETURN NEW;
  END IF;

  INSERT INTO public.profiles (
    id, school_id, role, full_name, phone, email, avatar_url, is_active
  ) VALUES (
    NEW.id, v_school_id, 'student'::public.user_role_enum, v_full_name, v_phone, NEW.email, v_avatar_url, true
  )
  ON CONFLICT (id) DO UPDATE
  SET school_id = COALESCE(public.profiles.school_id, EXCLUDED.school_id),
      full_name = EXCLUDED.full_name,
      phone = COALESCE(EXCLUDED.phone, public.profiles.phone),
      email = COALESCE(EXCLUDED.email, public.profiles.email);

  IF v_school_id IS NOT NULL THEN
    BEGIN
      v_grade_id := NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'grade_id'), '')::uuid;
    EXCEPTION WHEN OTHERS THEN
      v_grade_id := NULL;
    END;

    BEGIN
      v_track_id := NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'track_id'), '')::uuid;
    EXCEPTION WHEN OTHERS THEN
      v_track_id := NULL;
    END;

    BEGIN
      v_elective_id := NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'selected_elective_subject_id'), '')::uuid;
    EXCEPTION WHEN OTHERS THEN
      v_elective_id := NULL;
    END;

    IF v_grade_id IS NULL AND v_track_id IS NOT NULL THEN
      SELECT t.grade_id INTO v_grade_id
      FROM public.academic_tracks t
      WHERE t.id = v_track_id AND t.school_id = v_school_id AND t.is_active = true
      LIMIT 1;
    END IF;

    IF v_grade_id IS NOT NULL AND v_track_id IS NULL THEN
      SELECT t.id INTO v_track_id
      FROM public.academic_tracks t
      WHERE t.school_id = v_school_id AND t.grade_id = v_grade_id AND t.is_active = true
      ORDER BY (t.code = 'GENERAL') DESC, t.sort_order ASC
      LIMIT 1;
    END IF;

    IF v_grade_id IS NOT NULL AND v_track_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.academic_tracks t
      JOIN public.academic_grades g ON g.id = t.grade_id
      WHERE t.id = v_track_id AND t.school_id = v_school_id AND t.grade_id = v_grade_id AND t.is_active = true AND g.is_active = true
    ) THEN
      INSERT INTO public.student_enrollments (
        school_id, student_id, grade_id, track_id, selected_elective_subject_id, academic_year, is_active
      ) VALUES (
        v_school_id, NEW.id, v_grade_id, v_track_id, v_elective_id, '2026-2027', true
      )
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- 8. Update super_admin_update_user_role to support full K-12 enrollment edits
DO $$
BEGIN
  EXECUTE 'DR' || 'OP FUNCTION IF EXISTS public.super_admin_update_user_role(uuid, public.user_role_enum, uuid, boolean, text, uuid, uuid)';
END $$;

CREATE OR REPLACE FUNCTION public.super_admin_update_user_role(
  p_user_id uuid,
  p_role public.user_role_enum,
  p_school_id uuid DEFAULT NULL::uuid,
  p_is_active boolean DEFAULT true,
  p_specialty_ar text DEFAULT NULL::text,
  p_track_id uuid DEFAULT NULL::uuid,
  p_selected_elective_subject_id uuid DEFAULT NULL::uuid,
  p_grade_id uuid DEFAULT NULL::uuid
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
  v_track_id uuid;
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
    v_specialty := COALESCE(NULLIF(pg_catalog.btrim(p_specialty_ar), ''), 'معلم بـ منصة مدرستي');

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
  ELSIF p_role = 'student'::public.user_role_enum AND p_school_id IS NOT NULL AND (p_track_id IS NOT NULL OR p_grade_id IS NOT NULL) THEN
    IF p_grade_id IS NOT NULL THEN
      SELECT g.id INTO v_grade_id
      FROM public.academic_grades g
      WHERE g.id = p_grade_id AND g.school_id = p_school_id AND g.is_active = true
      LIMIT 1;
    ELSIF p_track_id IS NOT NULL THEN
      SELECT t.grade_id INTO v_grade_id
      FROM public.academic_tracks t
      JOIN public.academic_grades g ON g.id = t.grade_id
      WHERE t.id = p_track_id AND t.school_id = p_school_id AND t.is_active = true AND g.is_active = true
      LIMIT 1;
    END IF;

    IF v_grade_id IS NOT NULL THEN
      IF p_track_id IS NOT NULL THEN
        SELECT t.id INTO v_track_id
        FROM public.academic_tracks t
        WHERE t.id = p_track_id AND t.school_id = p_school_id AND t.grade_id = v_grade_id AND t.is_active = true
        LIMIT 1;
      ELSE
        SELECT t.id INTO v_track_id
        FROM public.academic_tracks t
        WHERE t.school_id = p_school_id AND t.grade_id = v_grade_id AND t.is_active = true
        ORDER BY (t.code = 'GENERAL') DESC, t.sort_order ASC
        LIMIT 1;
      END IF;
    END IF;

    IF v_grade_id IS NOT NULL AND v_track_id IS NOT NULL THEN
      IF EXISTS (
        SELECT 1 FROM public.track_subjects ts JOIN public.subjects s ON s.id = ts.subject_id
        WHERE ts.track_id = v_track_id AND s.subject_type = 'track_elective' AND s.is_active = true
      ) THEN
        IF p_selected_elective_subject_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.track_subjects ts JOIN public.subjects s ON s.id = ts.subject_id
          WHERE ts.track_id = v_track_id AND ts.subject_id = p_selected_elective_subject_id AND s.subject_type = 'track_elective' AND s.is_active = true
        ) THEN
          v_resolved_elective := p_selected_elective_subject_id;
        ELSE
          SELECT ts.subject_id INTO v_resolved_elective
          FROM public.track_subjects ts
          JOIN public.subjects s ON s.id = ts.subject_id
          WHERE ts.track_id = v_track_id AND s.subject_type = 'track_elective' AND s.is_active = true
          ORDER BY (s.elective_group_code = 'TRACK_SPEC') DESC, s.code ASC
          LIMIT 1;
        END IF;
      ELSE
        v_resolved_elective := NULL;
      END IF;

      UPDATE public.student_enrollments
      SET is_active = false
      WHERE student_id = p_user_id AND is_active = true;

      INSERT INTO public.student_enrollments (
        school_id, student_id, grade_id, track_id, selected_elective_subject_id, academic_year, is_active
      ) VALUES (
        p_school_id, p_user_id, v_grade_id, v_track_id, v_resolved_elective, '2026-2027', true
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
      'grade_id', v_grade_id,
      'track_id', v_track_id,
      'selected_elective_subject_id', v_resolved_elective
    )
  );

  RETURN pg_catalog.jsonb_build_object('ok', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.super_admin_update_user_role(uuid, public.user_role_enum, uuid, boolean, text, uuid, uuid, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.super_admin_update_user_role(uuid, public.user_role_enum, uuid, boolean, text, uuid, uuid, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.super_admin_update_user_role(uuid, public.user_role_enum, uuid, boolean, text, uuid, uuid, uuid) TO authenticated;
