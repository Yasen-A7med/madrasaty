-- 202612070022_convert_student_to_teacher_rpc.sql
-- Self-service atomic conversion for users who accidentally signed up as a student
-- while they are actually a teacher. Preserves all CISO role-escalation guards:
--   - Only active `student` accounts may call this RPC for themselves (`auth.uid()`).
--   - Never auto-approves the teacher (`is_approved = false`, `approval_status = 'pending'`, `school_id = NULL`).
--   - Cleanly cancels upcoming student bookings (reusing `cancel_student_booking` to preserve seat counts & waitlist promotions).
--   - Deactivates active student enrollments, provisions `teacher_profiles`, and logs an immutable `audit_logs` record.

CREATE OR REPLACE FUNCTION public.convert_student_to_teacher(
  p_specialty_ar text DEFAULT NULL,
  p_qualifications_ar text DEFAULT NULL,
  p_experience_years integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid;
  v_profile record;
  v_prev_school_id uuid;
  v_booking record;
  v_cancel_res jsonb;
  v_cancelled_count integer := 0;
  v_teacher_code text;
  v_specialty_ar text;
  v_qualifications_ar text;
  v_exp_years integer;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'unauthenticated',
      'message_ar', 'يجب تسجيل الدخول أولاً.'
    );
  END IF;

  SELECT id, role, school_id, is_active
  INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id
  FOR UPDATE;

  IF NOT FOUND OR NOT v_profile.is_active THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'profile_inactive',
      'message_ar', 'حسابك غير مفعل حالياً.'
    );
  END IF;

  IF v_profile.role = 'teacher'::public.user_role_enum THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'already_teacher',
      'message_ar', 'حسابك مسجّل بالفعل كمعلم.'
    );
  END IF;

  IF v_profile.role <> 'student'::public.user_role_enum THEN
    RETURN pg_catalog.jsonb_build_object(
      'ok', false,
      'code', 'role_not_convertible',
      'message_ar', 'لا يمكن تحويل هذا النوع من الحسابات إلى حساب معلم.'
    );
  END IF;

  v_prev_school_id := v_profile.school_id;

  -- Cancel upcoming active student bookings cleanly so seats & waitlists remain accurate
  FOR v_booking IN
    SELECT b.id
    FROM public.bookings b
    JOIN public.sessions s ON s.id = b.session_id
    WHERE b.student_id = v_user_id
      AND b.status IN ('confirmed', 'waitlisted')
      AND s.starts_at > pg_catalog.now()
    ORDER BY b.created_at ASC
  LOOP
    v_cancel_res := public.cancel_student_booking(v_booking.id);
    IF COALESCE((v_cancel_res ->> 'ok')::boolean, false) THEN
      v_cancelled_count := v_cancelled_count + 1;
    END IF;
  END LOOP;

  -- Deactivate active student enrollments while preserving historical records
  UPDATE public.student_enrollments
  SET is_active = false,
      updated_at = pg_catalog.now()
  WHERE student_id = v_user_id
    AND is_active = true;

  -- Switch role to teacher and detach student primary school binding
  UPDATE public.profiles
  SET role = 'teacher'::public.user_role_enum,
      school_id = NULL,
      updated_at = pg_catalog.now()
  WHERE id = v_user_id;

  -- Provision teacher_profiles cleanly (strictly pending approval; never auto-approved)
  v_teacher_code := 'T-' || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(v_user_id::text, '-', ''), 1, 6));
  v_specialty_ar := COALESCE(
    NULLIF(pg_catalog.btrim(p_specialty_ar), ''),
    'معلم بـ منصة مدرستي'
  );
  v_qualifications_ar := NULLIF(pg_catalog.btrim(p_qualifications_ar), '');
  v_exp_years := GREATEST(0, LEAST(50, COALESCE(p_experience_years, 0)));

  INSERT INTO public.teacher_profiles (
    id,
    school_id,
    teacher_code,
    specialty_ar,
    qualifications_ar,
    experience_years,
    is_approved,
    approval_status
  ) VALUES (
    v_user_id,
    NULL,
    v_teacher_code,
    v_specialty_ar,
    v_qualifications_ar,
    v_exp_years,
    false,
    'pending'
  )
  ON CONFLICT (id) DO UPDATE
  SET specialty_ar = COALESCE(NULLIF(pg_catalog.btrim(p_specialty_ar), ''), public.teacher_profiles.specialty_ar),
      qualifications_ar = COALESCE(NULLIF(pg_catalog.btrim(p_qualifications_ar), ''), public.teacher_profiles.qualifications_ar),
      experience_years = CASE
        WHEN p_experience_years IS NOT NULL AND p_experience_years > 0
          THEN GREATEST(0, LEAST(50, p_experience_years))
        ELSE public.teacher_profiles.experience_years
      END,
      updated_at = pg_catalog.now();

  -- Record immutable audit trail
  INSERT INTO public.audit_logs (
    school_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    details
  ) VALUES (
    v_prev_school_id,
    v_user_id,
    'student_converted_to_teacher',
    'profile',
    v_user_id,
    pg_catalog.jsonb_build_object(
      'previous_role', 'student',
      'new_role', 'teacher',
      'teacher_code', v_teacher_code,
      'cancelled_bookings_count', v_cancelled_count
    )
  );

  RETURN pg_catalog.jsonb_build_object(
    'ok', true,
    'teacher_code', v_teacher_code,
    'cancelled_bookings_count', v_cancelled_count
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.convert_student_to_teacher(text, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.convert_student_to_teacher(text, text, integer) TO authenticated;
