-- Migration 202611280014: Custom Gmail OTP Verifications & Exclusive Super Admin Control
-- 1. Custom Email OTP verification store (strictly server-side; zero client/anon RLS policies)
CREATE TABLE IF NOT EXISTS public.email_otp_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('student_register', 'teacher_register', 'password_reset')),
  code_hash text NOT NULL,
  encrypted_payload text NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts integer NOT NULL DEFAULT 5 CHECK (max_attempts >= 1),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_email_otp_verifications_email_created
  ON public.email_otp_verifications (email, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_email_otp_verifications_expires
  ON public.email_otp_verifications (expires_at);

ALTER TABLE public.email_otp_verifications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.email_otp_verifications FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_otp_verifications TO service_role;

-- 2. Re-enable private.is_super_admin() exclusively for ya3777250@gmail.com
CREATE OR REPLACE FUNCTION private.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (
      SELECT (
        p.role = 'super_admin'
        AND p.is_active = true
        AND pg_catalog.lower(COALESCE(p.email, '')) = 'ya3777250@gmail.com'
      )
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
    ),
    false
  );
$$;

REVOKE ALL ON FUNCTION private.is_super_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_super_admin() TO authenticated;

-- 3. Enforce single-account exclusivity trigger on public.profiles
CREATE OR REPLACE FUNCTION private.enforce_exclusive_super_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.role = 'super_admin'
     AND pg_catalog.lower(COALESCE(NEW.email, '')) <> 'ya3777250@gmail.com' THEN
    RAISE EXCEPTION 'super_admin role is strictly restricted to the platform owner account'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.role = 'super_admin'
     AND pg_catalog.lower(COALESCE(OLD.email, '')) = 'ya3777250@gmail.com'
     AND current_user NOT IN ('postgres', 'supabase_admin', 'service_role')
     AND (NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active) THEN
    RAISE EXCEPTION 'Platform super_admin status cannot be revoked through client APIs'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trg_enforce_exclusive_super_admin'
      AND tgrelid = 'public.profiles'::regclass
  ) THEN
    CREATE TRIGGER trg_enforce_exclusive_super_admin
      BEFORE INSERT OR UPDATE ON public.profiles
      FOR EACH ROW
      EXECUTE FUNCTION private.enforce_exclusive_super_admin();
  END IF;
END $$;

-- Demote any stray non-owner rows first, then elevate ya3777250@gmail.com exclusively
UPDATE public.profiles
SET role = 'school_admin'
WHERE role = 'super_admin'
  AND pg_catalog.lower(COALESCE(email, '')) <> 'ya3777250@gmail.com';

UPDATE public.profiles
SET role = 'super_admin',
    school_id = NULL,
    is_active = true
WHERE pg_catalog.lower(COALESCE(email, '')) = 'ya3777250@gmail.com';

INSERT INTO public.teacher_profiles (
  id, school_id, teacher_code, specialty_ar, qualifications_ar,
  experience_years, is_approved, approval_status, approved_at
)
SELECT
  p.id,
  NULL,
  'SA-001',
  'المشرف العام للمنصة',
  'إدارة عامة',
  0,
  true,
  'approved',
  pg_catalog.now()
FROM public.profiles p
WHERE pg_catalog.lower(COALESCE(p.email, '')) = 'ya3777250@gmail.com'
ON CONFLICT (id) DO UPDATE SET
  is_approved = true,
  approval_status = 'approved';

-- 4. Empower verified super_admin inside security-definer school/attendance/lecture RPCs
CREATE OR REPLACE FUNCTION public.review_teacher_membership(
  p_school_id uuid,
  p_teacher_id uuid,
  p_decision text,
  p_subject_ids uuid[] DEFAULT '{}'::uuid[],
  p_rejection_reason_ar text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_admin_id uuid;
  v_admin record;
  v_is_super boolean;
  v_school_name text;
  v_sub_id uuid;
BEGIN
  v_admin_id := auth.uid();
  IF v_admin_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'unauthenticated', 'message_ar', 'يجب تسجيل الدخول أولاً.');
  END IF;
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'validation_error', 'message_ar', 'قرار المراجعة غير صالح.');
  END IF;

  SELECT id, school_id, role, email, is_active INTO v_admin
  FROM public.profiles WHERE id = v_admin_id;

  v_is_super := (
    FOUND
    AND v_admin.is_active
    AND v_admin.role = 'super_admin'
    AND pg_catalog.lower(COALESCE(v_admin.email, '')) = 'ya3777250@gmail.com'
  );

  IF NOT FOUND OR NOT v_admin.is_active OR (NOT v_is_super AND (v_admin.role <> 'school_admin' OR v_admin.school_id IS DISTINCT FROM p_school_id)) THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'forbidden', 'message_ar', 'الصلاحية متاحة لإدارة هذه المدرسة فقط.');
  END IF;

  SELECT name_ar INTO v_school_name FROM public.schools WHERE id = p_school_id;

  INSERT INTO public.teacher_school_memberships (teacher_id, school_id, status, rejection_reason_ar, approved_by, approved_at)
  VALUES (
    p_teacher_id, p_school_id, p_decision,
    CASE WHEN p_decision = 'rejected' THEN NULLIF(pg_catalog.btrim(p_rejection_reason_ar), '') ELSE NULL END,
    CASE WHEN p_decision = 'approved' THEN v_admin_id ELSE NULL END,
    CASE WHEN p_decision = 'approved' THEN pg_catalog.now() ELSE NULL END
  )
  ON CONFLICT (teacher_id, school_id) DO UPDATE
  SET status = EXCLUDED.status,
      rejection_reason_ar = EXCLUDED.rejection_reason_ar,
      approved_by = EXCLUDED.approved_by,
      approved_at = EXCLUDED.approved_at;

  UPDATE public.teacher_profiles
  SET is_approved = CASE WHEN p_decision = 'approved' THEN true ELSE is_approved END,
      approval_status = CASE WHEN p_decision = 'approved' THEN 'approved' ELSE approval_status END,
      approved_by = CASE WHEN p_decision = 'approved' THEN COALESCE(approved_by, v_admin_id) ELSE approved_by END,
      approved_at = CASE WHEN p_decision = 'approved' THEN COALESCE(approved_at, pg_catalog.now()) ELSE approved_at END
  WHERE id = p_teacher_id;

  IF p_decision = 'approved' AND pg_catalog.array_length(p_subject_ids, 1) IS NOT NULL THEN
    FOREACH v_sub_id IN ARRAY p_subject_ids LOOP
      IF EXISTS (SELECT 1 FROM public.subjects s WHERE s.id = v_sub_id AND s.school_id = p_school_id AND s.is_active = true) THEN
        INSERT INTO public.teacher_subjects (school_id, teacher_id, subject_id)
        VALUES (p_school_id, p_teacher_id, v_sub_id)
        ON CONFLICT (teacher_id, subject_id) DO NOTHING;
      END IF;
    END LOOP;
  END IF;

  INSERT INTO public.notifications (school_id, recipient_id, type, title_ar, body_ar, metadata)
  VALUES (
    p_school_id, p_teacher_id,
    CASE WHEN p_decision = 'approved' THEN 'teacher_approved' ELSE 'teacher_rejected' END,
    CASE WHEN p_decision = 'approved' THEN 'تم اعتماد انضمامك للمدرسة' ELSE 'تحديث حول طلب الانضمام' END,
    CASE
      WHEN p_decision = 'approved' THEN 'تم اعتماد حسابك في ' || COALESCE(v_school_name, 'المدرسة') || ' ويمكنك الآن جدولة الحصص ورفع روابط المحاضرات.'
      ELSE 'تمت مراجعة طلبك في ' || COALESCE(v_school_name, 'المدرسة') || COALESCE(': ' || NULLIF(pg_catalog.btrim(p_rejection_reason_ar), ''), '.')
    END,
    pg_catalog.jsonb_build_object('school_id', p_school_id, 'decision', p_decision)
  );

  INSERT INTO public.audit_logs (school_id, actor_id, action, entity_type, entity_id, details)
  VALUES (p_school_id, v_admin_id, 'teacher_membership_reviewed', 'teacher_membership', p_teacher_id, pg_catalog.jsonb_build_object('decision', p_decision));

  RETURN pg_catalog.jsonb_build_object('ok', true, 'decision', p_decision);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_student_attendance_status(
  p_booking_id uuid,
  p_state text,
  p_late_minutes integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_actor_id uuid;
  v_actor record;
  v_is_super boolean := false;
  v_booking record;
  v_is_approved boolean := false;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'unauthenticated', 'message_ar', 'يجب تسجيل الدخول أولاً.');
  END IF;
  IF p_state NOT IN ('present', 'late', 'absent', 'reset') THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'validation_error', 'message_ar', 'حالة الحضور المختارة غير صالحة.');
  END IF;

  SELECT id, school_id, role, email, is_active INTO v_actor FROM public.profiles WHERE id = v_actor_id;
  v_is_super := (
    FOUND
    AND v_actor.is_active
    AND v_actor.role = 'super_admin'
    AND pg_catalog.lower(COALESCE(v_actor.email, '')) = 'ya3777250@gmail.com'
  );

  IF NOT FOUND OR NOT v_actor.is_active OR (NOT v_is_super AND v_actor.role NOT IN ('teacher', 'school_admin')) THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'forbidden', 'message_ar', 'تسجيل الحضور متاح للمعلم أو إدارة المدرسة فقط.');
  END IF;

  SELECT b.id, b.school_id, b.session_id, b.student_id, b.status, s.teacher_id
  INTO v_booking
  FROM public.bookings b JOIN public.sessions s ON s.id = b.session_id
  WHERE b.id = p_booking_id FOR UPDATE OF b;

  IF NOT FOUND THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'not_found', 'message_ar', 'سجل الطالب غير موجود.');
  END IF;
  IF v_booking.status IN ('waitlisted', 'cancelled_by_student', 'cancelled_by_system') THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'invalid_status', 'message_ar', 'لا يمكن تحضير طالب ملغى أو في قائمة الانتظار.');
  END IF;

  IF NOT v_is_super THEN
    IF v_actor.role = 'school_admin' AND v_booking.school_id <> v_actor.school_id THEN
      RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'forbidden', 'message_ar', 'لا تملك صلاحية التعديل في هذه المدرسة.');
    END IF;
    IF v_actor.role = 'teacher' THEN
      IF v_booking.teacher_id <> v_actor_id THEN
        RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'forbidden', 'message_ar', 'يمكنك تسجيل الحضور لطلاب حصصك فقط.');
      END IF;
      SELECT EXISTS (SELECT 1 FROM public.teacher_school_memberships tsm WHERE tsm.teacher_id = v_actor_id AND tsm.school_id = v_booking.school_id AND tsm.status = 'approved') INTO v_is_approved;
      IF NOT v_is_approved AND v_actor.school_id IS DISTINCT FROM v_booking.school_id THEN
        RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'forbidden', 'message_ar', 'حسابك غير معتمد لهذه المدرسة.');
      END IF;
    END IF;
  END IF;

  IF p_state = 'present' THEN
    UPDATE public.bookings SET status = 'checked_in'::public.booking_status_enum, attendance_flag = 'on_time', late_minutes = 0, checked_in_at = COALESCE(checked_in_at, pg_catalog.now()), checked_in_by = v_actor_id WHERE id = v_booking.id;
  ELSIF p_state = 'late' THEN
    UPDATE public.bookings SET status = 'checked_in'::public.booking_status_enum, attendance_flag = 'late', late_minutes = GREATEST(1, COALESCE(p_late_minutes, 10)), checked_in_at = COALESCE(checked_in_at, pg_catalog.now()), checked_in_by = v_actor_id WHERE id = v_booking.id;
  ELSIF p_state = 'absent' THEN
    UPDATE public.bookings SET status = 'no_show'::public.booking_status_enum, attendance_flag = 'absent', late_minutes = 0, checked_in_at = NULL, checked_in_by = NULL WHERE id = v_booking.id;
  ELSE
    UPDATE public.bookings SET status = 'confirmed'::public.booking_status_enum, attendance_flag = 'on_time', late_minutes = 0, checked_in_at = NULL, checked_in_by = NULL WHERE id = v_booking.id;
  END IF;

  INSERT INTO public.audit_logs (school_id, actor_id, action, entity_type, entity_id, details)
  VALUES (v_booking.school_id, v_actor_id, 'attendance_state_changed', 'booking', v_booking.id, pg_catalog.jsonb_build_object('state', p_state, 'session_id', v_booking.session_id));

  RETURN pg_catalog.jsonb_build_object('ok', true, 'state', p_state, 'booking_id', v_booking.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_lecture_secret_password(
  p_lecture_id uuid,
  p_password text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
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
  IF pg_catalog.char_length(COALESCE(p_password, '')) < 4 THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'weak_password', 'message_ar', 'يجب أن تكون كلمة المرور ٤ أحرف على الأقل.');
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
  INSERT INTO public.lecture_secrets (lecture_id, password_hash) VALUES (p_lecture_id, v_hash)
  ON CONFLICT (lecture_id) DO UPDATE SET password_hash = EXCLUDED.password_hash;
  UPDATE public.lecture_access_grants SET expires_at = pg_catalog.now() - interval '1 second' WHERE lecture_id = p_lecture_id;
  RETURN pg_catalog.jsonb_build_object('ok', true);
END;
$$;
