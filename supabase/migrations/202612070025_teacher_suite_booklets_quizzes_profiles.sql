-- 202612070025_teacher_suite_booklets_quizzes_profiles.sql
-- Teacher Completeness Upgrade:
-- 1. Multi-subject, multi-grade, and WhatsApp profile fields on `public.teacher_profiles`.
-- 2. Study Booklets / Notes library (`public.teacher_booklets`) with strict HTTPS + RLS.
-- 3. Interactive MCQ Quizzes (`public.teacher_quizzes`, `public.quiz_questions`, `public.quiz_attempts`)
--    with zero answer-key exposure to students and server-side auto-grading RPC.
-- 4. Public Teacher Directory, Public Teacher Profile, Public Booklets, and Public Quizzes RPCs
--    exposing zero PII (never exposing `profiles.email` or `profiles.phone`).

-- =============================================================================
-- 1. Extend teacher_profiles with multi-subjects, multi-grades & WhatsApp
-- =============================================================================
ALTER TABLE public.teacher_profiles
  ADD COLUMN IF NOT EXISTS teaching_subjects text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS teaching_grades text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS whatsapp_phone text;

ALTER TABLE public.teacher_profiles
  DROP CONSTRAINT IF EXISTS teacher_profiles_whatsapp_chk;

ALTER TABLE public.teacher_profiles
  ADD CONSTRAINT teacher_profiles_whatsapp_chk
  CHECK (
    whatsapp_phone IS NULL
    OR whatsapp_phone ~ '^01[0125][0-9]{8}$'
  );

CREATE INDEX IF NOT EXISTS idx_teacher_profiles_code
  ON public.teacher_profiles (teacher_code);

CREATE INDEX IF NOT EXISTS idx_teacher_profiles_subjects_gin
  ON public.teacher_profiles USING gin (teaching_subjects);

CREATE INDEX IF NOT EXISTS idx_teacher_profiles_grades_gin
  ON public.teacher_profiles USING gin (teaching_grades);

-- =============================================================================
-- 2. Study Booklets / PDF Notes (`public.teacher_booklets`)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.teacher_booklets (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  school_id uuid REFERENCES public.schools(id) ON DELETE SET NULL,
  title_ar text NOT NULL,
  description_ar text,
  grade_code text NOT NULL,
  subject_name_ar text NOT NULL,
  file_url text NOT NULL,
  pages_count integer,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT teacher_booklets_title_chk CHECK (pg_catalog.char_length(pg_catalog.btrim(title_ar)) >= 3),
  CONSTRAINT teacher_booklets_subject_chk CHECK (pg_catalog.char_length(pg_catalog.btrim(subject_name_ar)) >= 2),
  CONSTRAINT teacher_booklets_grade_chk CHECK (pg_catalog.char_length(pg_catalog.btrim(grade_code)) >= 2),
  CONSTRAINT teacher_booklets_url_chk CHECK (file_url ~* '^https://'),
  CONSTRAINT teacher_booklets_pages_chk CHECK (pages_count IS NULL OR (pages_count >= 1 AND pages_count <= 2000))
);

CREATE INDEX IF NOT EXISTS idx_teacher_booklets_teacher
  ON public.teacher_booklets (teacher_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_teacher_booklets_public_catalog
  ON public.teacher_booklets (grade_code, subject_name_ar, created_at DESC)
  WHERE is_published = true;

CREATE OR REPLACE TRIGGER trg_teacher_booklets_updated_at
  BEFORE UPDATE ON public.teacher_booklets
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.teacher_booklets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_booklets FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.teacher_booklets FROM PUBLIC, anon;
GRANT SELECT ON public.teacher_booklets TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.teacher_booklets TO authenticated;

DROP POLICY IF EXISTS teacher_booklets_select ON public.teacher_booklets;
CREATE POLICY teacher_booklets_select ON public.teacher_booklets
  FOR SELECT TO anon, authenticated
  USING (
    is_published = true
    OR teacher_id = (SELECT auth.uid())
    OR (SELECT private.is_super_admin())
  );

DROP POLICY IF EXISTS teacher_booklets_insert ON public.teacher_booklets;
CREATE POLICY teacher_booklets_insert ON public.teacher_booklets
  FOR INSERT TO authenticated
  WITH CHECK (
    (
      teacher_id = (SELECT auth.uid())
      AND (SELECT private.current_app_role()) = 'teacher'::public.user_role_enum
    )
    OR (SELECT private.is_super_admin())
  );

DROP POLICY IF EXISTS teacher_booklets_update ON public.teacher_booklets;
CREATE POLICY teacher_booklets_update ON public.teacher_booklets
  FOR UPDATE TO authenticated
  USING (
    (
      teacher_id = (SELECT auth.uid())
      AND (SELECT private.current_app_role()) = 'teacher'::public.user_role_enum
    )
    OR (SELECT private.is_super_admin())
  )
  WITH CHECK (
    (
      teacher_id = (SELECT auth.uid())
      AND (SELECT private.current_app_role()) = 'teacher'::public.user_role_enum
    )
    OR (SELECT private.is_super_admin())
  );

DROP POLICY IF EXISTS teacher_booklets_delete ON public.teacher_booklets;
CREATE POLICY teacher_booklets_delete ON public.teacher_booklets
  FOR DELETE TO authenticated
  USING (
    (
      teacher_id = (SELECT auth.uid())
      AND (SELECT private.current_app_role()) = 'teacher'::public.user_role_enum
    )
    OR (SELECT private.is_super_admin())
  );

-- =============================================================================
-- 3. Interactive MCQ Quizzes (`teacher_quizzes`, `quiz_questions`, `quiz_attempts`)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.teacher_quizzes (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  school_id uuid REFERENCES public.schools(id) ON DELETE SET NULL,
  title_ar text NOT NULL,
  description_ar text,
  grade_code text NOT NULL,
  subject_name_ar text NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 15,
  pass_percent integer NOT NULL DEFAULT 50,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT teacher_quizzes_title_chk CHECK (pg_catalog.char_length(pg_catalog.btrim(title_ar)) >= 3),
  CONSTRAINT teacher_quizzes_subject_chk CHECK (pg_catalog.char_length(pg_catalog.btrim(subject_name_ar)) >= 2),
  CONSTRAINT teacher_quizzes_grade_chk CHECK (pg_catalog.char_length(pg_catalog.btrim(grade_code)) >= 2),
  CONSTRAINT teacher_quizzes_duration_chk CHECK (duration_minutes >= 2 AND duration_minutes <= 180),
  CONSTRAINT teacher_quizzes_pass_chk CHECK (pass_percent >= 10 AND pass_percent <= 100)
);

CREATE INDEX IF NOT EXISTS idx_teacher_quizzes_teacher
  ON public.teacher_quizzes (teacher_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_teacher_quizzes_public_catalog
  ON public.teacher_quizzes (grade_code, subject_name_ar, created_at DESC)
  WHERE is_published = true;

CREATE OR REPLACE TRIGGER trg_teacher_quizzes_updated_at
  BEFORE UPDATE ON public.teacher_quizzes
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.teacher_quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_quizzes FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.teacher_quizzes FROM PUBLIC, anon;
GRANT SELECT ON public.teacher_quizzes TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.teacher_quizzes TO authenticated;

DROP POLICY IF EXISTS teacher_quizzes_select ON public.teacher_quizzes;
CREATE POLICY teacher_quizzes_select ON public.teacher_quizzes
  FOR SELECT TO anon, authenticated
  USING (
    is_published = true
    OR teacher_id = (SELECT auth.uid())
    OR (SELECT private.is_super_admin())
  );

DROP POLICY IF EXISTS teacher_quizzes_insert ON public.teacher_quizzes;
CREATE POLICY teacher_quizzes_insert ON public.teacher_quizzes
  FOR INSERT TO authenticated
  WITH CHECK (
    (
      teacher_id = (SELECT auth.uid())
      AND (SELECT private.current_app_role()) = 'teacher'::public.user_role_enum
    )
    OR (SELECT private.is_super_admin())
  );

DROP POLICY IF EXISTS teacher_quizzes_update ON public.teacher_quizzes;
CREATE POLICY teacher_quizzes_update ON public.teacher_quizzes
  FOR UPDATE TO authenticated
  USING (
    (
      teacher_id = (SELECT auth.uid())
      AND (SELECT private.current_app_role()) = 'teacher'::public.user_role_enum
    )
    OR (SELECT private.is_super_admin())
  )
  WITH CHECK (
    (
      teacher_id = (SELECT auth.uid())
      AND (SELECT private.current_app_role()) = 'teacher'::public.user_role_enum
    )
    OR (SELECT private.is_super_admin())
  );

DROP POLICY IF EXISTS teacher_quizzes_delete ON public.teacher_quizzes;
CREATE POLICY teacher_quizzes_delete ON public.teacher_quizzes
  FOR DELETE TO authenticated
  USING (
    (
      teacher_id = (SELECT auth.uid())
      AND (SELECT private.current_app_role()) = 'teacher'::public.user_role_enum
    )
    OR (SELECT private.is_super_admin())
  );

-- Quiz questions: answer keys NEVER readable directly by students/anon
CREATE TABLE IF NOT EXISTS public.quiz_questions (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES public.teacher_quizzes(id) ON DELETE CASCADE,
  sort_order integer NOT NULL DEFAULT 0,
  question_ar text NOT NULL,
  options_ar text[] NOT NULL,
  correct_option_index smallint NOT NULL,
  explanation_ar text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT quiz_questions_text_chk CHECK (pg_catalog.char_length(pg_catalog.btrim(question_ar)) >= 2),
  CONSTRAINT quiz_questions_options_len_chk CHECK (
    pg_catalog.array_length(options_ar, 1) >= 2
    AND pg_catalog.array_length(options_ar, 1) <= 4
  ),
  CONSTRAINT quiz_questions_correct_idx_chk CHECK (
    correct_option_index >= 0
    AND correct_option_index < pg_catalog.array_length(options_ar, 1)
  )
);

CREATE INDEX IF NOT EXISTS idx_quiz_questions_quiz_order
  ON public.quiz_questions (quiz_id, sort_order);

ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_questions FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.quiz_questions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quiz_questions TO authenticated;

DROP POLICY IF EXISTS quiz_questions_owner_all ON public.quiz_questions;
CREATE POLICY quiz_questions_owner_all ON public.quiz_questions
  FOR ALL TO authenticated
  USING (
    (SELECT private.is_super_admin())
    OR EXISTS (
      SELECT 1
      FROM public.teacher_quizzes q
      WHERE q.id = quiz_questions.quiz_id
        AND q.teacher_id = (SELECT auth.uid())
        AND (SELECT private.current_app_role()) = 'teacher'::public.user_role_enum
    )
  )
  WITH CHECK (
    (SELECT private.is_super_admin())
    OR EXISTS (
      SELECT 1
      FROM public.teacher_quizzes q
      WHERE q.id = quiz_questions.quiz_id
        AND q.teacher_id = (SELECT auth.uid())
        AND (SELECT private.current_app_role()) = 'teacher'::public.user_role_enum
    )
  );

-- Quiz attempts: read-only via RLS for owner/student; inserts strictly through submit_quiz_attempt RPC
CREATE TABLE IF NOT EXISTS public.quiz_attempts (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES public.teacher_quizzes(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  score integer NOT NULL,
  total_questions integer NOT NULL,
  percentage numeric(5, 2) NOT NULL,
  passed boolean NOT NULL DEFAULT false,
  submitted_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT quiz_attempts_score_chk CHECK (score >= 0 AND score <= total_questions),
  CONSTRAINT quiz_attempts_total_chk CHECK (total_questions >= 1),
  CONSTRAINT quiz_attempts_pct_chk CHECK (percentage >= 0 AND percentage <= 100)
);

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_quiz_submitted
  ON public.quiz_attempts (quiz_id, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_student_submitted
  ON public.quiz_attempts (student_id, submitted_at DESC);

ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.quiz_attempts FROM PUBLIC, anon;
GRANT SELECT ON public.quiz_attempts TO authenticated;

DROP POLICY IF EXISTS quiz_attempts_select ON public.quiz_attempts;
CREATE POLICY quiz_attempts_select ON public.quiz_attempts
  FOR SELECT TO authenticated
  USING (
    student_id = (SELECT auth.uid())
    OR (SELECT private.is_super_admin())
    OR EXISTS (
      SELECT 1
      FROM public.teacher_quizzes q
      WHERE q.id = quiz_attempts.quiz_id
        AND q.teacher_id = (SELECT auth.uid())
        AND (SELECT private.current_app_role()) = 'teacher'::public.user_role_enum
    )
  );

-- =============================================================================
-- 4. SECURITY DEFINER Public Read & Server-Graded Quiz RPCs
-- =============================================================================

-- 4.1 Safe quiz questions payload (no answer keys or explanations leaked pre-submit)
CREATE OR REPLACE FUNCTION public.get_quiz_questions_for_student(p_quiz_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_quiz record;
  v_questions jsonb;
BEGIN
  SELECT
    q.id,
    q.title_ar,
    q.description_ar,
    q.grade_code,
    q.subject_name_ar,
    q.duration_minutes,
    q.pass_percent,
    q.is_published,
    p.full_name AS teacher_name,
    tp.teacher_code
  INTO v_quiz
  FROM public.teacher_quizzes q
  JOIN public.profiles p ON p.id = q.teacher_id
  LEFT JOIN public.teacher_profiles tp ON tp.id = q.teacher_id
  WHERE q.id = p_quiz_id
    AND p.is_active = true
    AND (
      q.is_published = true
      OR q.teacher_id = auth.uid()
      OR (SELECT private.is_super_admin())
    );

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('found', false);
  END IF;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', qq.id,
        'sort_order', qq.sort_order,
        'question_ar', qq.question_ar,
        'options_ar', qq.options_ar
      )
      ORDER BY qq.sort_order ASC, qq.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_questions
  FROM public.quiz_questions qq
  WHERE qq.quiz_id = v_quiz.id;

  RETURN pg_catalog.jsonb_build_object(
    'found', true,
    'quiz', pg_catalog.jsonb_build_object(
      'id', v_quiz.id,
      'title_ar', v_quiz.title_ar,
      'description_ar', v_quiz.description_ar,
      'grade_code', v_quiz.grade_code,
      'subject_name_ar', v_quiz.subject_name_ar,
      'duration_minutes', v_quiz.duration_minutes,
      'pass_percent', v_quiz.pass_percent,
      'teacher_name', v_quiz.teacher_name,
      'teacher_code', COALESCE(v_quiz.teacher_code, '')
    ),
    'questions', v_questions
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_quiz_questions_for_student(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_quiz_questions_for_student(uuid) TO anon, authenticated;

-- 4.2 Server-side quiz auto-grading & immutable attempt creation
CREATE OR REPLACE FUNCTION public.submit_quiz_attempt(
  p_quiz_id uuid,
  p_answers jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid;
  v_profile_active boolean;
  v_quiz record;
  v_q record;
  v_answers jsonb;
  v_total integer := 0;
  v_score integer := 0;
  v_selected_raw text;
  v_selected_idx integer;
  v_is_correct boolean;
  v_pct numeric(5, 2);
  v_passed boolean;
  v_attempt_id uuid;
  v_review jsonb := '[]'::jsonb;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'unauthenticated',
      'message_ar', 'يجب تسجيل الدخول لتسليم الامتحان وحفظ درجتك.'
    );
  END IF;

  SELECT is_active INTO v_profile_active
  FROM public.profiles
  WHERE id = v_user_id;

  IF NOT FOUND OR NOT COALESCE(v_profile_active, false) THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'forbidden',
      'message_ar', 'حسابك غير مفعل حالياً.'
    );
  END IF;

  SELECT id, pass_percent, is_published
  INTO v_quiz
  FROM public.teacher_quizzes
  WHERE id = p_quiz_id
    AND (is_published = true OR teacher_id = v_user_id OR (SELECT private.is_super_admin()));

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'not_found',
      'message_ar', 'الامتحان غير متاح حالياً.'
    );
  END IF;

  v_answers := COALESCE(p_answers, '{}'::jsonb);

  FOR v_q IN
    SELECT id, sort_order, question_ar, options_ar, correct_option_index, explanation_ar
    FROM public.quiz_questions
    WHERE quiz_id = v_quiz.id
    ORDER BY sort_order ASC, created_at ASC
  LOOP
    v_total := v_total + 1;
    v_selected_idx := NULL;
    v_selected_raw := v_answers ->> v_q.id::text;

    IF v_selected_raw IS NOT NULL AND v_selected_raw ~ '^[0-9]+$' THEN
      v_selected_idx := v_selected_raw::integer;
    END IF;

    v_is_correct := (v_selected_idx IS NOT NULL AND v_selected_idx = v_q.correct_option_index);
    IF v_is_correct THEN
      v_score := v_score + 1;
    END IF;

    v_review := v_review || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'question_id', v_q.id,
        'question_ar', v_q.question_ar,
        'options_ar', v_q.options_ar,
        'selected_index', v_selected_idx,
        'correct_option_index', v_q.correct_option_index,
        'is_correct', v_is_correct,
        'explanation_ar', v_q.explanation_ar
      )
    );
  END LOOP;

  IF v_total = 0 THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'no_questions',
      'message_ar', 'لا توجد أسئلة مسجلة في هذا الامتحان بعد.'
    );
  END IF;

  v_pct := pg_catalog.round((v_score::numeric * 100.0) / v_total::numeric, 2);
  v_passed := (v_pct >= v_quiz.pass_percent::numeric);

  INSERT INTO public.quiz_attempts (
    quiz_id, student_id, answers, score, total_questions, percentage, passed
  ) VALUES (
    v_quiz.id, v_user_id, v_answers, v_score, v_total, v_pct, v_passed
  )
  RETURNING id INTO v_attempt_id;

  RETURN pg_catalog.jsonb_build_object(
    'ok', true,
    'attempt_id', v_attempt_id,
    'score', v_score,
    'total_questions', v_total,
    'percentage', v_pct,
    'passed', v_passed,
    'pass_percent', v_quiz.pass_percent,
    'review', v_review
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_quiz_attempt(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_quiz_attempt(uuid, jsonb) TO authenticated;

-- 4.3 Public Teachers Directory RPC (zero private PII exposed)
CREATE OR REPLACE FUNCTION public.get_public_teachers_directory()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'teacher_id', p.id,
        'teacher_code', COALESCE(tp.teacher_code, ''),
        'full_name', p.full_name,
        'avatar_url', p.avatar_url,
        'specialty_ar', COALESCE(tp.specialty_ar, 'معلم بـ منصة مدرستي'),
        'bio_ar', tp.bio_ar,
        'qualifications_ar', tp.qualifications_ar,
        'experience_years', COALESCE(tp.experience_years, 0),
        'teaching_subjects', COALESCE(tp.teaching_subjects, '{}'::text[]),
        'teaching_grades', COALESCE(tp.teaching_grades, '{}'::text[]),
        'whatsapp_phone', tp.whatsapp_phone,
        'schools_count', (
          SELECT pg_catalog.count(*)::integer
          FROM public.teacher_school_memberships tsm
          JOIN public.schools s ON s.id = tsm.school_id
          WHERE tsm.teacher_id = p.id
            AND tsm.status = 'approved'
            AND s.is_active = true
        ),
        'lectures_count', (
          SELECT pg_catalog.count(*)::integer
          FROM public.lectures l
          WHERE l.teacher_id = p.id
            AND l.visibility = 'public'::public.lecture_visibility_enum
            AND l.is_published = true
        ),
        'booklets_count', (
          SELECT pg_catalog.count(*)::integer
          FROM public.teacher_booklets tb
          WHERE tb.teacher_id = p.id
            AND tb.is_published = true
        ),
        'quizzes_count', (
          SELECT pg_catalog.count(*)::integer
          FROM public.teacher_quizzes tq
          WHERE tq.teacher_id = p.id
            AND tq.is_published = true
        )
      )
      ORDER BY p.created_at DESC
    ),
    '[]'::jsonb
  )
  FROM public.profiles p
  JOIN public.teacher_profiles tp ON tp.id = p.id
  WHERE p.role = 'teacher'::public.user_role_enum
    AND p.is_active = true;
$function$;

REVOKE ALL ON FUNCTION public.get_public_teachers_directory() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_teachers_directory() TO anon, authenticated;

-- 4.4 Public Teacher Profile RPC (`/teachers/[teacherCode]`)
CREATE OR REPLACE FUNCTION public.get_public_teacher_profile(p_teacher_code text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_clean_code text;
  v_teacher record;
  v_schools jsonb;
  v_booklets jsonb;
  v_quizzes jsonb;
  v_lectures jsonb;
BEGIN
  v_clean_code := pg_catalog.upper(pg_catalog.btrim(COALESCE(p_teacher_code, '')));
  IF v_clean_code = '' THEN
    RETURN pg_catalog.jsonb_build_object('found', false);
  END IF;

  SELECT
    p.id AS teacher_id,
    p.full_name,
    p.avatar_url,
    tp.teacher_code,
    tp.specialty_ar,
    tp.bio_ar,
    tp.qualifications_ar,
    tp.experience_years,
    tp.teaching_subjects,
    tp.teaching_grades,
    tp.whatsapp_phone
  INTO v_teacher
  FROM public.teacher_profiles tp
  JOIN public.profiles p ON p.id = tp.id
  WHERE pg_catalog.upper(tp.teacher_code) = v_clean_code
    AND p.role = 'teacher'::public.user_role_enum
    AND p.is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('found', false);
  END IF;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'slug', s.slug,
        'name_ar', s.name_ar,
        'governorate', s.governorate
      )
      ORDER BY s.name_ar ASC
    ),
    '[]'::jsonb
  )
  INTO v_schools
  FROM public.teacher_school_memberships tsm
  JOIN public.schools s ON s.id = tsm.school_id
  WHERE tsm.teacher_id = v_teacher.teacher_id
    AND tsm.status = 'approved'
    AND s.is_active = true;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', tb.id,
        'title_ar', tb.title_ar,
        'description_ar', tb.description_ar,
        'grade_code', tb.grade_code,
        'subject_name_ar', tb.subject_name_ar,
        'file_url', tb.file_url,
        'pages_count', tb.pages_count,
        'created_at', tb.created_at
      )
      ORDER BY tb.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_booklets
  FROM public.teacher_booklets tb
  WHERE tb.teacher_id = v_teacher.teacher_id
    AND tb.is_published = true;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', tq.id,
        'title_ar', tq.title_ar,
        'description_ar', tq.description_ar,
        'grade_code', tq.grade_code,
        'subject_name_ar', tq.subject_name_ar,
        'duration_minutes', tq.duration_minutes,
        'pass_percent', tq.pass_percent,
        'questions_count', (
          SELECT pg_catalog.count(*)::integer
          FROM public.quiz_questions qq
          WHERE qq.quiz_id = tq.id
        ),
        'created_at', tq.created_at
      )
      ORDER BY tq.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_quizzes
  FROM public.teacher_quizzes tq
  WHERE tq.teacher_id = v_teacher.teacher_id
    AND tq.is_published = true;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', l.id,
        'title_ar', l.title_ar,
        'description_ar', l.description_ar,
        'duration_minutes', l.duration_minutes,
        'school_slug', sc.slug,
        'school_name_ar', sc.name_ar,
        'subject_name_ar', COALESCE(sb.name_ar, v_teacher.specialty_ar),
        'created_at', l.created_at
      )
      ORDER BY l.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_lectures
  FROM public.lectures l
  JOIN public.schools sc ON sc.id = l.school_id
  LEFT JOIN public.subjects sb ON sb.id = l.subject_id
  WHERE l.teacher_id = v_teacher.teacher_id
    AND l.visibility = 'public'::public.lecture_visibility_enum
    AND l.is_published = true;

  RETURN pg_catalog.jsonb_build_object(
    'found', true,
    'teacher', pg_catalog.jsonb_build_object(
      'teacher_id', v_teacher.teacher_id,
      'teacher_code', v_teacher.teacher_code,
      'full_name', v_teacher.full_name,
      'avatar_url', v_teacher.avatar_url,
      'specialty_ar', v_teacher.specialty_ar,
      'bio_ar', v_teacher.bio_ar,
      'qualifications_ar', v_teacher.qualifications_ar,
      'experience_years', v_teacher.experience_years,
      'teaching_subjects', COALESCE(v_teacher.teaching_subjects, '{}'::text[]),
      'teaching_grades', COALESCE(v_teacher.teaching_grades, '{}'::text[]),
      'whatsapp_phone', v_teacher.whatsapp_phone
    ),
    'schools', v_schools,
    'booklets', v_booklets,
    'quizzes', v_quizzes,
    'lectures', v_lectures
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_public_teacher_profile(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_teacher_profile(text) TO anon, authenticated;

-- 4.5 Public Booklets & Quizzes Catalog RPCs (join teacher display names cleanly without opening private profiles RLS)
CREATE OR REPLACE FUNCTION public.get_public_booklets_catalog()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', tb.id,
        'title_ar', tb.title_ar,
        'description_ar', tb.description_ar,
        'grade_code', tb.grade_code,
        'subject_name_ar', tb.subject_name_ar,
        'file_url', tb.file_url,
        'pages_count', tb.pages_count,
        'created_at', tb.created_at,
        'teacher_name', p.full_name,
        'teacher_code', COALESCE(tp.teacher_code, '')
      )
      ORDER BY tb.created_at DESC
    ),
    '[]'::jsonb
  )
  FROM public.teacher_booklets tb
  JOIN public.profiles p ON p.id = tb.teacher_id
  LEFT JOIN public.teacher_profiles tp ON tp.id = tb.teacher_id
  WHERE tb.is_published = true
    AND p.is_active = true;
$function$;

REVOKE ALL ON FUNCTION public.get_public_booklets_catalog() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_booklets_catalog() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_public_quizzes_catalog()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', tq.id,
        'title_ar', tq.title_ar,
        'description_ar', tq.description_ar,
        'grade_code', tq.grade_code,
        'subject_name_ar', tq.subject_name_ar,
        'duration_minutes', tq.duration_minutes,
        'pass_percent', tq.pass_percent,
        'questions_count', (
          SELECT pg_catalog.count(*)::integer
          FROM public.quiz_questions qq
          WHERE qq.quiz_id = tq.id
        ),
        'created_at', tq.created_at,
        'teacher_name', p.full_name,
        'teacher_code', COALESCE(tp.teacher_code, '')
      )
      ORDER BY tq.created_at DESC
    ),
    '[]'::jsonb
  )
  FROM public.teacher_quizzes tq
  JOIN public.profiles p ON p.id = tq.teacher_id
  LEFT JOIN public.teacher_profiles tp ON tp.id = tq.teacher_id
  WHERE tq.is_published = true
    AND p.is_active = true
    AND EXISTS (
      SELECT 1 FROM public.quiz_questions qq WHERE qq.quiz_id = tq.id
    );
$function$;

REVOKE ALL ON FUNCTION public.get_public_quizzes_catalog() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_quizzes_catalog() TO anon, authenticated;

-- 4.6 Teacher's Quiz Attempts Reader (exposes student display name only to owning quiz teacher)
CREATE OR REPLACE FUNCTION public.get_teacher_quiz_attempts()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', qa.id,
        'quiz_id', qa.quiz_id,
        'quiz_title_ar', tq.title_ar,
        'student_id', qa.student_id,
        'student_name', p.full_name,
        'score', qa.score,
        'total_questions', qa.total_questions,
        'percentage', qa.percentage,
        'passed', qa.passed,
        'submitted_at', qa.submitted_at
      )
      ORDER BY qa.submitted_at DESC
    ),
    '[]'::jsonb
  )
  FROM public.quiz_attempts qa
  JOIN public.teacher_quizzes tq ON tq.id = qa.quiz_id
  JOIN public.profiles p ON p.id = qa.student_id
  WHERE (
    tq.teacher_id = (SELECT auth.uid())
    AND (SELECT private.current_app_role()) = 'teacher'::public.user_role_enum
  )
  OR (SELECT private.is_super_admin());
$function$;

REVOKE ALL ON FUNCTION public.get_teacher_quiz_attempts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_teacher_quiz_attempts() TO authenticated;
