-- 202612020018_ciso_rls_privilege_and_rpc_hardening.sql
-- CISO Hardening Migration:
-- 1. Block non-privileged self-modification of profiles.school_id, profiles.email, teacher_profiles.school_id, teacher_profiles.teacher_code.
-- 2. Restrict teacher SELECT on profiles strictly to students booked in that teacher's own sessions (eliminating school-wide minors PII exposure) & remove legacy gate_scanner role from RLS.
-- 3. Restrict teacher_profiles INSERT policy strictly to role = 'teacher'.
-- 4. Add Postgres-enforced failed-attempt lockout on secret lectures (`lecture_secrets`) & per-user throttling on `register_custom_school`.
-- 5. Resolve email_otp_verifications RLS deny-all explicit policy.

-- 1. Harden profiles privilege-column protection trigger
CREATE OR REPLACE FUNCTION private.protect_profile_privilege_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_caller_id uuid;
  v_caller_role public.user_role_enum;
  v_caller_school_id uuid;
BEGIN
  IF current_user IN ('postgres', 'supabase_admin', 'service_role') THEN
    RETURN NEW;
  END IF;

  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated profile modification is not permitted'
      USING ERRCODE = '42501';
  END IF;

  SELECT p.role, p.school_id
  INTO v_caller_role, v_caller_school_id
  FROM public.profiles p
  WHERE p.id = v_caller_id;

  IF v_caller_role = 'school_admin' AND OLD.school_id = v_caller_school_id AND OLD.id <> v_caller_id THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.school_id IS DISTINCT FROM OLD.school_id
       OR NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'School administrators cannot reassign school, email, or change role directly'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.id <> v_caller_id THEN
    RAISE EXCEPTION 'Cannot edit another user profile'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Role escalation is not permitted'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.school_id IS DISTINCT FROM OLD.school_id THEN
    RAISE EXCEPTION 'School reassignment must go through authorized onboarding RPC'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.email IS DISTINCT FROM OLD.email THEN
    RAISE EXCEPTION 'Profile email cannot be modified directly'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'Account status cannot be self-modified'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

-- 2. Harden teacher_profiles privilege-column protection trigger
CREATE OR REPLACE FUNCTION private.protect_teacher_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_caller_id uuid;
  v_caller_role public.user_role_enum;
  v_caller_school_id uuid;
BEGIN
  IF current_user IN ('postgres', 'supabase_admin', 'service_role') THEN
    RETURN NEW;
  END IF;

  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated teacher profile modification is not permitted'
      USING ERRCODE = '42501';
  END IF;

  SELECT p.role, p.school_id
  INTO v_caller_role, v_caller_school_id
  FROM public.profiles p
  WHERE p.id = v_caller_id;

  IF v_caller_role = 'school_admin' AND (
    OLD.school_id = v_caller_school_id
    OR EXISTS (
      SELECT 1 FROM public.teacher_school_memberships tsm
      WHERE tsm.teacher_id = OLD.id AND tsm.school_id = v_caller_school_id
    )
  ) THEN
    IF NEW.school_id IS DISTINCT FROM OLD.school_id OR NEW.teacher_code IS DISTINCT FROM OLD.teacher_code THEN
      RAISE EXCEPTION 'Cannot reassign primary school_id or teacher_code directly'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.is_approved IS DISTINCT FROM OLD.is_approved
     OR NEW.approval_status IS DISTINCT FROM OLD.approval_status
     OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
     OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
     OR NEW.school_id IS DISTINCT FROM OLD.school_id
     OR NEW.teacher_code IS DISTINCT FROM OLD.teacher_code THEN
    RAISE EXCEPTION 'Only administrators or system workflows can modify teacher approval or tenant binding'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

-- 3. Tighten RLS policies on profiles, bookings, teacher_profiles, email_otp_verifications
DROP POLICY IF EXISTS profiles_select_authenticated ON public.profiles;
CREATE POLICY profiles_select_authenticated ON public.profiles
  FOR SELECT TO authenticated
  USING (
    (SELECT private.is_super_admin())
    OR id = (SELECT auth.uid())
    OR (
      (SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum
      AND (
        school_id = (SELECT private.current_school_id())
        OR EXISTS (
          SELECT 1
          FROM public.teacher_school_memberships tsm
          WHERE tsm.teacher_id = profiles.id
            AND tsm.school_id = (SELECT private.current_school_id())
        )
      )
    )
    OR (
      (SELECT private.current_app_role()) = 'teacher'::public.user_role_enum
      AND EXISTS (
        SELECT 1
        FROM public.bookings b
        JOIN public.sessions s ON s.id = b.session_id
        WHERE b.student_id = profiles.id
          AND s.teacher_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS bookings_select_authenticated ON public.bookings;
CREATE POLICY bookings_select_authenticated ON public.bookings
  FOR SELECT TO authenticated
  USING (
    student_id = (SELECT auth.uid())
    OR (SELECT private.is_super_admin())
    OR (
      (SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum
      AND school_id = (SELECT private.current_school_id())
    )
    OR (
      (SELECT private.current_app_role()) = 'teacher'::public.user_role_enum
      AND EXISTS (
        SELECT 1
        FROM public.sessions s
        WHERE s.id = bookings.session_id
          AND s.teacher_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS teacher_profiles_insert_authenticated ON public.teacher_profiles;
CREATE POLICY teacher_profiles_insert_authenticated ON public.teacher_profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.is_super_admin())
    OR (
      id = (SELECT auth.uid())
      AND is_approved = false
      AND (SELECT private.current_app_role()) = 'teacher'::public.user_role_enum
    )
    OR (
      (SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum
      AND school_id = (SELECT private.current_school_id())
    )
  );

DROP POLICY IF EXISTS email_otp_verifications_deny_all ON public.email_otp_verifications;
CREATE POLICY email_otp_verifications_deny_all ON public.email_otp_verifications
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);

-- 4. Brute-force lockout on secret lectures (`lecture_secrets`)
ALTER TABLE public.lecture_secrets
  ADD COLUMN IF NOT EXISTS failed_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until timestamptz;

CREATE OR REPLACE FUNCTION public.set_lecture_secret_password(
  p_lecture_id uuid,
  p_password text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_caller_role public.user_role_enum;
  v_caller_school uuid;
  v_caller_email text;
  v_lecture RECORD;
  v_hash text;
  v_is_super boolean := false;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'unauthenticated', 'message_ar', 'يجب تسجيل الدخول أولاً.');
  END IF;
  IF pg_catalog.char_length(COALESCE(p_password, '')) < 6 THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'weak_password', 'message_ar', 'يجب أن تكون كلمة المرور ٦ أحرف على الأقل.');
  END IF;
  SELECT role, school_id, email INTO v_caller_role, v_caller_school, v_caller_email
  FROM public.profiles WHERE id = v_user_id AND is_active = true;

  v_is_super := (
    v_caller_role = 'super_admin'
    AND pg_catalog.lower(COALESCE(v_caller_email, '')) = 'ya3777250@gmail.com'
  );

  SELECT id, school_id, teacher_id INTO v_lecture FROM public.lectures WHERE id = p_lecture_id;
  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'not_found', 'message_ar', 'المحاضرة غير موجودة.');
  END IF;
  IF NOT (v_is_super OR (v_caller_role = 'school_admin' AND v_caller_school = v_lecture.school_id) OR v_lecture.teacher_id = v_user_id) THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'forbidden', 'message_ar', 'لا تملك صلاحية تعديل كلمة مرور هذه المحاضرة.');
  END IF;

  v_hash := extensions.crypt(p_password, extensions.gen_salt('bf', 10));
  INSERT INTO public.lecture_secrets (lecture_id, password_hash, failed_attempts, locked_until)
  VALUES (p_lecture_id, v_hash, 0, NULL)
  ON CONFLICT (lecture_id) DO UPDATE
  SET password_hash = EXCLUDED.password_hash,
      failed_attempts = 0,
      locked_until = NULL;

  UPDATE public.lecture_access_grants
  SET expires_at = pg_catalog.now() - interval '1 second'
  WHERE lecture_id = p_lecture_id;

  RETURN pg_catalog.jsonb_build_object('ok', true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.unlock_secret_lecture(
  p_school_slug text,
  p_share_token text,
  p_password text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user_id uuid;
  v_caller_role public.user_role_enum;
  v_caller_school uuid;
  v_lecture RECORD;
  v_secret RECORD;
  v_has_active_grant boolean := false;
  v_has_attendance boolean := false;
  v_is_admin boolean := false;
  v_media RECORD;
  v_next_attempts integer;
BEGIN
  v_user_id := auth.uid();
  SELECT l.id, l.school_id, l.session_id, l.visibility, l.is_published, l.teacher_id
  INTO v_lecture
  FROM public.lectures l
  JOIN public.schools s ON s.id = l.school_id
  WHERE s.slug = p_school_slug
    AND s.is_active = true
    AND l.share_token = p_share_token;

  IF NOT FOUND OR (NOT v_lecture.is_published AND v_user_id IS DISTINCT FROM v_lecture.teacher_id) THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'not_found', 'message_ar', 'الرابط غير صحيح أو لم تعد المحاضرة متاحة.');
  END IF;

  IF v_user_id IS NOT NULL THEN
    SELECT role, school_id INTO v_caller_role, v_caller_school
    FROM public.profiles
    WHERE id = v_user_id AND is_active = true;
    v_is_admin := (v_caller_role = 'school_admin' AND v_caller_school = v_lecture.school_id);
  END IF;

  IF v_lecture.visibility = 'attendees_only' AND v_user_id IS DISTINCT FROM v_lecture.teacher_id AND NOT v_is_admin THEN
    IF v_user_id IS NULL THEN
      RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'unauthenticated', 'message_ar', 'سجّل دخولك أولاً للتحقق من حضورك في الحصة.');
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.session_id = v_lecture.session_id
        AND b.student_id = v_user_id
        AND b.status = 'checked_in'
    ) INTO v_has_attendance;
    IF NOT v_has_attendance THEN
      RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'attendance_required', 'message_ar', 'هذه المحاضرة متاحة فقط للطلاب الذين سجل المعلم حضورهم في الحصة.');
    END IF;
  END IF;

  IF v_lecture.visibility = 'secret' AND v_user_id IS DISTINCT FROM v_lecture.teacher_id AND NOT v_is_admin THEN
    IF v_user_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.lecture_access_grants g
        WHERE g.lecture_id = v_lecture.id
          AND g.user_id = v_user_id
          AND g.expires_at > pg_catalog.now()
      ) INTO v_has_active_grant;
    END IF;

    IF NOT v_has_active_grant THEN
      SELECT ls.password_hash, ls.failed_attempts, ls.locked_until
      INTO v_secret
      FROM public.lecture_secrets ls
      WHERE ls.lecture_id = v_lecture.id
      FOR UPDATE;

      IF NOT FOUND OR v_secret.password_hash IS NULL THEN
        RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_password', 'message_ar', 'كلمة المرور غير صحيحة. تأكد من الحروف وأعد المحاولة.');
      END IF;

      IF v_secret.locked_until IS NOT NULL AND v_secret.locked_until > pg_catalog.now() THEN
        RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'locked_temporarily', 'message_ar', 'تم إيقاف التحقق مؤقتاً لـ ٥ دقائق بسبب تكرار المحاولات الخاطئة.');
      END IF;

      IF extensions.crypt(COALESCE(p_password, ''), v_secret.password_hash) <> v_secret.password_hash THEN
        v_next_attempts := COALESCE(v_secret.failed_attempts, 0) + 1;
        UPDATE public.lecture_secrets
        SET failed_attempts = CASE WHEN v_next_attempts >= 8 THEN 0 ELSE v_next_attempts END,
            locked_until = CASE WHEN v_next_attempts >= 8 THEN pg_catalog.now() + interval '5 minutes' ELSE NULL END
        WHERE lecture_id = v_lecture.id;

        RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_password', 'message_ar', 'كلمة المرور غير صحيحة. تأكد من الحروف وأعد المحاولة.');
      END IF;

      IF COALESCE(v_secret.failed_attempts, 0) > 0 OR v_secret.locked_until IS NOT NULL THEN
        UPDATE public.lecture_secrets
        SET failed_attempts = 0,
            locked_until = NULL
        WHERE lecture_id = v_lecture.id;
      END IF;
    END IF;
  END IF;

  IF v_user_id IS NOT NULL THEN
    INSERT INTO public.lecture_access_grants (lecture_id, user_id, expires_at)
    VALUES (v_lecture.id, v_user_id, pg_catalog.now() + interval '4 hours')
    ON CONFLICT (lecture_id, user_id) DO UPDATE
    SET expires_at = pg_catalog.now() + interval '4 hours';
  END IF;

  SELECT lm.storage_path, lm.external_video_url
  INTO v_media
  FROM public.lecture_media lm
  WHERE lm.lecture_id = v_lecture.id;

  RETURN pg_catalog.jsonb_build_object(
    'ok', true,
    'lecture_id', v_lecture.id,
    'storage_path', NULL,
    'external_video_url', v_media.external_video_url
  );
END;
$function$;

-- 5. Throttle custom school creation spam in register_custom_school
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
  v_grade_id uuid;
  v_t_eng uuid;
  v_t_med uuid;
  v_t_bus uuid;
  v_t_art uuid;
  v_s_prog uuid;
  v_s_chem uuid;
  v_s_math uuid;
  v_s_phys uuid;
  v_s_bus uuid;
  v_s_acc uuid;
  v_s_psy uuid;
  v_s_it uuid;
  v_s_fr uuid;
  v_s_de uuid;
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
  VALUES (v_slug, v_clean_name, v_clean_name, 'مصر', 'عام', 'school', '#0A1F44', 15, true)
  RETURNING id INTO v_school_id;

  INSERT INTO public.academic_grades (school_id, code, name_ar, name_en, sort_order, is_active)
  VALUES (v_school_id, 'SEC_2_BACC', 'الصف الثاني الثانوي (نظام البكالوريا)', 'Grade 11 — 2nd Secondary Baccalaureate', 1, true)
  RETURNING id INTO v_grade_id;

  INSERT INTO public.academic_tracks (school_id, grade_id, code, name_ar, name_en, color_hex, icon_key, sort_order, is_active)
  VALUES (v_school_id, v_grade_id, 'ENG_TRACK', 'مسار الهندسة وعلوم الحاسب', 'Engineering & Computer Science Track', '#2563EB', 'cpu', 1, true)
  RETURNING id INTO v_t_eng;

  INSERT INTO public.academic_tracks (school_id, grade_id, code, name_ar, name_en, color_hex, icon_key, sort_order, is_active)
  VALUES (v_school_id, v_grade_id, 'MED_TRACK', 'مسار الطب وعلوم الحياة', 'Medicine & Life Sciences Track', '#059669', 'microscope', 2, true)
  RETURNING id INTO v_t_med;

  INSERT INTO public.academic_tracks (school_id, grade_id, code, name_ar, name_en, color_hex, icon_key, sort_order, is_active)
  VALUES (v_school_id, v_grade_id, 'BUS_TRACK', 'مسار الأعمال', 'Business Track', '#D97706', 'briefcase', 3, true)
  RETURNING id INTO v_t_bus;

  INSERT INTO public.academic_tracks (school_id, grade_id, code, name_ar, name_en, color_hex, icon_key, sort_order, is_active)
  VALUES (v_school_id, v_grade_id, 'ART_TRACK', 'مسار الآداب والفنون', 'Arts & Humanities Track', '#7C3AED', 'book-open', 4, true)
  RETURNING id INTO v_t_art;

  INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, color_hex, is_active) VALUES
    (v_school_id, v_grade_id, 'ARABIC_LANG', 'اللغة العربية', 'Arabic Language', 'common', NULL, '#1E3A8A', true),
    (v_school_id, v_grade_id, 'ENGLISH_LANG', 'اللغة الأجنبية الأولى', 'First Foreign Language', 'common', NULL, '#0284C7', true),
    (v_school_id, v_grade_id, 'HISTORY', 'التاريخ المصري', 'Egyptian History', 'common', NULL, '#B45309', true),
    (v_school_id, v_grade_id, 'FINANCIAL_LITERACY', 'الثقافة المالية', 'Financial Literacy', 'common', 'NON_GRADED', '#047857', true),
    (v_school_id, v_grade_id, 'PHYSICAL_EDUCATION', 'التربية الرياضية', 'Physical Education', 'common', 'NON_GRADED', '#0D9488', true);

  INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, color_hex, is_active)
  VALUES (v_school_id, v_grade_id, 'PROGRAMMING_CS', 'البرمجة والذكاء الاصطناعي', 'Programming & AI', 'track_elective', 'TRACK_SPEC', '#2563EB', true) RETURNING id INTO v_s_prog;
  INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, color_hex, is_active)
  VALUES (v_school_id, v_grade_id, 'CHEMISTRY', 'الكيمياء', 'Chemistry', 'track_elective', 'TRACK_SPEC', '#059669', true) RETURNING id INTO v_s_chem;
  INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, color_hex, is_active)
  VALUES (v_school_id, v_grade_id, 'MATHEMATICS', 'الرياضيات', 'Mathematics', 'track_elective', 'TRACK_SPEC', '#1D4ED8', true) RETURNING id INTO v_s_math;
  INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, color_hex, is_active)
  VALUES (v_school_id, v_grade_id, 'PHYSICS', 'الفيزياء', 'Physics', 'track_elective', 'TRACK_SPEC', '#0F766E', true) RETURNING id INTO v_s_phys;
  INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, color_hex, is_active)
  VALUES (v_school_id, v_grade_id, 'BUSINESS_ADMIN', 'إدارة الأعمال', 'Business Administration', 'track_elective', 'TRACK_SPEC', '#D97706', true) RETURNING id INTO v_s_bus;
  INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, color_hex, is_active)
  VALUES (v_school_id, v_grade_id, 'ACCOUNTING', 'المحاسبة', 'Accounting', 'track_elective', 'TRACK_SPEC', '#B45309', true) RETURNING id INTO v_s_acc;
  INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, color_hex, is_active)
  VALUES (v_school_id, v_grade_id, 'PSYCHOLOGY', 'علم النفس', 'Psychology', 'track_elective', 'TRACK_SPEC', '#7C3AED', true) RETURNING id INTO v_s_psy;
  INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, color_hex, is_active)
  VALUES (v_school_id, v_grade_id, 'SECOND_LANG_IT', 'اللغة الإيطالية', 'Italian', 'track_elective', 'SECOND_LANG', '#6D28D9', true) RETURNING id INTO v_s_it;
  INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, color_hex, is_active)
  VALUES (v_school_id, v_grade_id, 'SECOND_LANG_FR', 'اللغة الفرنسية', 'French', 'track_elective', 'SECOND_LANG', '#4338CA', true) RETURNING id INTO v_s_fr;
  INSERT INTO public.subjects (school_id, grade_id, code, name_ar, name_en, subject_type, elective_group_code, color_hex, is_active)
  VALUES (v_school_id, v_grade_id, 'SECOND_LANG_DE', 'اللغة الألمانية', 'German', 'track_elective', 'SECOND_LANG', '#3730A3', true) RETURNING id INTO v_s_de;

  INSERT INTO public.track_subjects (school_id, track_id, subject_id, is_mandatory, elective_group_code) VALUES
    (v_school_id, v_t_eng, v_s_prog, false, 'TRACK_SPEC'),
    (v_school_id, v_t_eng, v_s_chem, false, 'TRACK_SPEC'),
    (v_school_id, v_t_med, v_s_math, false, 'TRACK_SPEC'),
    (v_school_id, v_t_med, v_s_phys, false, 'TRACK_SPEC'),
    (v_school_id, v_t_bus, v_s_bus, false, 'TRACK_SPEC'),
    (v_school_id, v_t_bus, v_s_acc, false, 'TRACK_SPEC'),
    (v_school_id, v_t_art, v_s_psy, false, 'TRACK_SPEC'),
    (v_school_id, v_t_art, v_s_it, false, 'SECOND_LANG'),
    (v_school_id, v_t_art, v_s_fr, false, 'SECOND_LANG'),
    (v_school_id, v_t_art, v_s_de, false, 'SECOND_LANG');

  INSERT INTO public.halls (school_id, code, name_ar, building_ar, floor_label_ar, max_capacity, status)
  VALUES (v_school_id, 'HALL-1', 'مدرج ١', 'المبنى الرئيسي', 'الدور الأول', 60, 'active');

  INSERT INTO public.audit_logs (school_id, actor_id, action, entity_type, entity_id, details)
  VALUES (v_school_id, v_user_id, 'custom_school_registered', 'school', v_school_id, pg_catalog.jsonb_build_object('slug', v_slug));

  RETURN pg_catalog.jsonb_build_object('ok', true, 'school_id', v_school_id, 'slug', v_slug);
END;
$function$;
