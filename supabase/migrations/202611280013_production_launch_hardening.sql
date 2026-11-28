-- 202611280013_production_launch_hardening.sql
-- Production launch security hardening:
-- 1. Lock out all seeded demo accounts & demo sessions so no shared credentials exist in production.
-- 2. Restrict complete_student_onboarding strictly to active student accounts.
-- 3. Harden legacy book_student_seat & verify_and_checkin_qr functions cleanly.
-- 4. Eliminate multiple permissive SELECT policies on public.lecture_secrets.

UPDATE public.profiles
SET is_active = false
WHERE email LIKE '%@%.modarrag.app'
   OR email LIKE '%@modarrag.app';

UPDATE public.teacher_profiles
SET is_approved = false,
    approval_status = 'rejected'
WHERE id IN (
  '66666666-6666-4666-8666-666666666611',
  '66666666-6666-4666-8666-666666666612',
  '66666666-6666-4666-8666-666666666613',
  '66666666-6666-4666-8666-666666666614'
);

UPDATE public.teacher_school_memberships
SET status = 'rejected',
    rejection_reason_ar = 'Demo account deactivated prior to production launch'
WHERE teacher_id IN (
  '66666666-6666-4666-8666-666666666611',
  '66666666-6666-4666-8666-666666666612',
  '66666666-6666-4666-8666-666666666613',
  '66666666-6666-4666-8666-666666666614'
);

UPDATE public.sessions
SET status = 'cancelled',
    cancellation_reason = 'Pre-launch demo cleanup'
WHERE id IN (
  '77777777-7777-4777-8777-777777777701',
  '77777777-7777-4777-8777-777777777702',
  '77777777-7777-4777-8777-777777777703',
  '77777777-7777-4777-8777-777777777704'
)
AND status <> 'cancelled';

UPDATE auth.users
SET banned_until = '2099-12-31T00:00:00Z'::timestamptz,
    encrypted_password = extensions.crypt(pg_catalog.gen_random_uuid()::text, extensions.gen_salt('bf'))
WHERE email LIKE '%@%.modarrag.app'
   OR email LIKE '%@modarrag.app';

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

  SELECT g.id INTO v_grade_id FROM public.academic_grades g WHERE g.school_id = p_school_id AND g.code = 'SEC_2_BACC' AND g.is_active = true LIMIT 1;
  IF v_grade_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_grade', 'message_ar', 'الصف الثاني الثانوي بكالوريا غير مهيأ في هذه المدرسة.');
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.academic_tracks t WHERE t.id = p_track_id AND t.school_id = p_school_id AND t.grade_id = v_grade_id AND t.is_active = true) INTO v_track_valid;
  IF NOT v_track_valid THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_track', 'message_ar', 'المسار الدراسي غير متاح في هذه المدرسة.');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.track_subjects ts JOIN public.subjects s ON s.id = ts.subject_id
    WHERE ts.track_id = p_track_id AND s.subject_type = 'track_elective' AND s.is_active = true
  ) INTO v_requires_elective;

  IF v_requires_elective THEN
    IF p_selected_elective_subject_id IS NULL THEN
      RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'elective_required', 'message_ar', 'يرجى اختيار اللغة الثانية الخاصة بهذا المسار.');
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM public.track_subjects ts JOIN public.subjects s ON s.id = ts.subject_id
      WHERE ts.track_id = p_track_id AND ts.subject_id = p_selected_elective_subject_id AND s.subject_type = 'track_elective' AND s.is_active = true
    ) INTO v_elective_valid;
    IF NOT v_elective_valid THEN
      RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_elective', 'message_ar', 'اللغة الثانية المختارة غير مطابقة للمسار.');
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

  RETURN pg_catalog.jsonb_build_object('ok', true, 'enrollment_id', v_enrollment_id, 'school_id', p_school_id, 'grade_id', v_grade_id, 'track_id', v_track_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.book_student_seat(
  p_session_id uuid,
  p_qr_token_hash text,
  p_qr_nonce text,
  p_booking_id uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  RETURN public.reserve_student_seat(p_session_id, p_booking_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.verify_and_checkin_qr(
  p_booking_id uuid,
  p_session_id uuid,
  p_qr_token_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  RETURN pg_catalog.jsonb_build_object('ok', false, 'result', 'forbidden', 'code', 'forbidden', 'message_ar', 'يرجى تسجيل الحضور بالاسم من كشف المعلم.');
END;
$function$;

ALTER POLICY lecture_secrets_owner_select ON public.lecture_secrets USING (false);
