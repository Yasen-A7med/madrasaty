-- Fix complete_student_onboarding v_track_id typo, empower super_admin across profiles/teachers/lectures RLS,
-- expose active public school subjects/tracks to authenticated catalog queries (/lectures),
-- and add atomic SECURITY DEFINER super_admin_update_user_role RPC.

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

  RETURN pg_catalog.jsonb_build_object(
    'ok', true,
    'enrollment_id', v_enrollment_id,
    'school_id', p_school_id,
    'grade_id', v_grade_id,
    'track_id', p_track_id
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.super_admin_update_user_role(
  p_user_id uuid,
  p_role public.user_role_enum,
  p_school_id uuid DEFAULT NULL::uuid,
  p_is_active boolean DEFAULT true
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
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL OR NOT private.is_super_admin() THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'forbidden', 'message_ar', 'هذه الصلاحية للمشرف العام فقط.');
  END IF;

  IF p_role = 'super_admin'::public.user_role_enum THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'forbidden', 'message_ar', 'دور المشرف العام حصري ولا يمكن منحه لحساب آخر.');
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
    INSERT INTO public.teacher_profiles (
      id, school_id, teacher_code, specialty_ar, is_approved, approval_status, approved_by, approved_at
    ) VALUES (
      p_user_id, p_school_id, v_teacher_code, 'معلم ثانوي عام — بكالوريا', true, 'approved', v_actor_id, pg_catalog.now()
    )
    ON CONFLICT (id) DO UPDATE
    SET school_id = COALESCE(EXCLUDED.school_id, public.teacher_profiles.school_id),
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
      'is_active', COALESCE(p_is_active, true)
    )
  );

  RETURN pg_catalog.jsonb_build_object('ok', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.super_admin_update_user_role(uuid, public.user_role_enum, uuid, boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.super_admin_update_user_role(uuid, public.user_role_enum, uuid, boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.super_admin_update_user_role(uuid, public.user_role_enum, uuid, boolean) TO authenticated;

-- Empower super_admin visibility & write access across profiles, teacher tables, and lectures
ALTER POLICY profiles_select_authenticated ON public.profiles
  USING (
    (SELECT private.is_super_admin())
    OR (id = (SELECT auth.uid()))
    OR (((SELECT private.current_app_role()) = ANY (ARRAY['school_admin'::public.user_role_enum, 'gate_scanner'::public.user_role_enum]))
      AND ((school_id = (SELECT private.current_school_id()))
        OR EXISTS (SELECT 1 FROM public.teacher_school_memberships tsm WHERE tsm.teacher_id = profiles.id AND tsm.school_id = (SELECT private.current_school_id()))))
    OR (((SELECT private.current_app_role()) = 'teacher'::public.user_role_enum)
      AND (((school_id IS NOT NULL) AND (SELECT private.is_approved_teacher_for_school(profiles.school_id)))
        OR EXISTS (SELECT 1 FROM public.bookings b JOIN public.sessions s ON s.id = b.session_id WHERE b.student_id = profiles.id AND s.teacher_id = (SELECT auth.uid()))))
  );

ALTER POLICY teacher_profiles_select_authenticated ON public.teacher_profiles
  USING (
    (SELECT private.is_super_admin())
    OR (id = (SELECT auth.uid()))
    OR (school_id = (SELECT private.current_school_id()))
    OR EXISTS (
      SELECT 1 FROM public.teacher_school_memberships tsm
      WHERE tsm.teacher_id = teacher_profiles.id
        AND (tsm.school_id = (SELECT private.current_school_id())
          OR (tsm.status = 'approved' AND tsm.school_id IN (SELECT schools.id FROM public.schools WHERE schools.is_active = true)))
    )
  );

ALTER POLICY teacher_profiles_insert_authenticated ON public.teacher_profiles
  WITH CHECK (
    (SELECT private.is_super_admin())
    OR ((id = (SELECT auth.uid())) AND (is_approved = false))
    OR (((SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum) AND (school_id = (SELECT private.current_school_id())))
  );

ALTER POLICY teacher_profiles_update_authenticated ON public.teacher_profiles
  USING (
    (SELECT private.is_super_admin())
    OR (id = (SELECT auth.uid()))
    OR (((SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum)
      AND ((school_id = (SELECT private.current_school_id()))
        OR EXISTS (SELECT 1 FROM public.teacher_school_memberships tsm WHERE tsm.teacher_id = teacher_profiles.id AND tsm.school_id = (SELECT private.current_school_id()))))
  )
  WITH CHECK (
    (SELECT private.is_super_admin())
    OR (id = (SELECT auth.uid()))
    OR (((SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum)
      AND ((school_id = (SELECT private.current_school_id()))
        OR EXISTS (SELECT 1 FROM public.teacher_school_memberships tsm WHERE tsm.teacher_id = teacher_profiles.id AND tsm.school_id = (SELECT private.current_school_id()))))
  );

ALTER POLICY tsm_select_authenticated ON public.teacher_school_memberships
  USING (
    (SELECT private.is_super_admin())
    OR (teacher_id = (SELECT auth.uid()))
    OR (((SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum) AND (school_id = (SELECT private.current_school_id())))
  );

ALTER POLICY tsm_insert_authenticated ON public.teacher_school_memberships
  WITH CHECK (
    (SELECT private.is_super_admin())
    OR ((teacher_id = (SELECT auth.uid())) AND (status = 'pending') AND ((SELECT private.current_app_role()) = 'teacher'::public.user_role_enum))
  );

ALTER POLICY tsm_update_authenticated ON public.teacher_school_memberships
  USING (
    (SELECT private.is_super_admin())
    OR (((SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum) AND (school_id = (SELECT private.current_school_id())))
    OR ((teacher_id = (SELECT auth.uid())) AND (status = 'rejected'))
  )
  WITH CHECK (
    (SELECT private.is_super_admin())
    OR (((SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum) AND (school_id = (SELECT private.current_school_id())))
    OR ((teacher_id = (SELECT auth.uid())) AND (status = 'pending'))
  );

ALTER POLICY lectures_select_authenticated ON public.lectures
  USING (
    (SELECT private.is_super_admin())
    OR (((SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum) AND (school_id = (SELECT private.current_school_id())))
    OR (teacher_id = (SELECT auth.uid()))
    OR ((is_published = true)
      AND (visibility = ANY (ARRAY['public'::public.lecture_visibility_enum, 'attendees_only'::public.lecture_visibility_enum]))
      AND EXISTS (SELECT 1 FROM public.schools s WHERE s.id = lectures.school_id AND s.is_active = true)
      AND ((visibility = 'public'::public.lecture_visibility_enum) OR (school_id = (SELECT private.current_school_id()))))
  );

ALTER POLICY lectures_insert_authenticated ON public.lectures
  WITH CHECK (
    (SELECT private.is_super_admin())
    OR (((SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum) AND (school_id = (SELECT private.current_school_id())))
    OR (((SELECT private.current_app_role()) = 'teacher'::public.user_role_enum)
      AND (teacher_id = (SELECT auth.uid()))
      AND (SELECT private.is_approved_teacher_for_school(lectures.school_id)))
  );

ALTER POLICY lectures_update_authenticated ON public.lectures
  USING (
    (SELECT private.is_super_admin())
    OR (((SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum) AND (school_id = (SELECT private.current_school_id())))
    OR (teacher_id = (SELECT auth.uid()))
  )
  WITH CHECK (
    (SELECT private.is_super_admin())
    OR (((SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum) AND (school_id = (SELECT private.current_school_id())))
    OR (teacher_id = (SELECT auth.uid()))
  );

ALTER POLICY lectures_delete_authenticated ON public.lectures
  USING (
    (SELECT private.is_super_admin())
    OR (((SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum) AND (school_id = (SELECT private.current_school_id())))
    OR (teacher_id = (SELECT auth.uid()))
  );

-- Allow authenticated users (like students in School A browsing global /lectures) to view active catalog tracks/subjects
ALTER POLICY subjects_select_authenticated ON public.subjects
  USING (
    (SELECT private.is_super_admin())
    OR (school_id = (SELECT private.current_school_id()))
    OR (is_active = true AND EXISTS (SELECT 1 FROM public.schools s WHERE s.id = subjects.school_id AND s.is_active = true))
  );

ALTER POLICY academic_tracks_select_authenticated ON public.academic_tracks
  USING (
    (SELECT private.is_super_admin())
    OR (school_id = (SELECT private.current_school_id()))
    OR (is_active = true AND EXISTS (SELECT 1 FROM public.schools s WHERE s.id = academic_tracks.school_id AND s.is_active = true))
  );

ALTER POLICY track_subjects_select_authenticated ON public.track_subjects
  USING (
    (SELECT private.is_super_admin())
    OR (school_id = (SELECT private.current_school_id()))
    OR EXISTS (SELECT 1 FROM public.schools s WHERE s.id = track_subjects.school_id AND s.is_active = true)
  );
