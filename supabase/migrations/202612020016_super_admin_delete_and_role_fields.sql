-- Remove gate_scanner usage, extend super_admin_update_user_role with specialty_ar & track_id,
-- and add complete super_admin_delete_user RPC (cleans all public records + auth.users).

UPDATE public.profiles
SET role = 'student'::public.user_role_enum
WHERE role = 'gate_scanner'::public.user_role_enum;

DROP FUNCTION IF EXISTS public.super_admin_update_user_role(uuid, public.user_role_enum, uuid, boolean);

CREATE OR REPLACE FUNCTION public.super_admin_update_user_role(
  p_user_id uuid,
  p_role public.user_role_enum,
  p_school_id uuid DEFAULT NULL::uuid,
  p_is_active boolean DEFAULT true,
  p_specialty_ar text DEFAULT NULL::text,
  p_track_id uuid DEFAULT NULL::uuid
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
      UPDATE public.student_enrollments
      SET is_active = false
      WHERE student_id = p_user_id AND is_active = true;

      INSERT INTO public.student_enrollments (
        school_id, student_id, grade_id, track_id, academic_year, is_active
      ) VALUES (
        p_school_id, p_user_id, v_grade_id, p_track_id, '2026-2027', true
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
      'track_id', p_track_id
    )
  );

  RETURN pg_catalog.jsonb_build_object('ok', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.super_admin_update_user_role(uuid, public.user_role_enum, uuid, boolean, text, uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.super_admin_update_user_role(uuid, public.user_role_enum, uuid, boolean, text, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.super_admin_update_user_role(uuid, public.user_role_enum, uuid, boolean, text, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.super_admin_delete_user(
  p_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_actor_id uuid;
  v_target record;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL OR NOT private.is_super_admin() THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'forbidden', 'message_ar', 'هذه الصلاحية للمشرف العام فقط.');
  END IF;

  IF p_user_id = v_actor_id THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'forbidden', 'message_ar', 'لا يمكن حذف حسابك الرئيسي.');
  END IF;

  SELECT id, email, role INTO v_target
  FROM public.profiles
  WHERE id = p_user_id;

  IF FOUND AND (
    pg_catalog.lower(COALESCE(v_target.email, '')) = 'ya3777250@gmail.com'
    OR v_target.role = 'super_admin'::public.user_role_enum
  ) THEN
    RETURN pg_catalog.jsonb_build_object('ok', false, 'code', 'forbidden', 'message_ar', 'لا يمكن حذف حساب المشرف العام الرئيسي.');
  END IF;

  UPDATE public.audit_logs SET actor_id = NULL WHERE actor_id = p_user_id;
  UPDATE public.teacher_profiles SET approved_by = NULL WHERE approved_by = p_user_id;
  UPDATE public.teacher_school_memberships SET approved_by = NULL WHERE approved_by = p_user_id;

  DELETE FROM public.lecture_access WHERE user_id = p_user_id;
  DELETE FROM public.lectures WHERE teacher_id = p_user_id;
  DELETE FROM public.bookings WHERE student_id = p_user_id;
  DELETE FROM public.sessions WHERE teacher_id = p_user_id;
  DELETE FROM public.student_enrollments WHERE student_id = p_user_id;
  DELETE FROM public.teacher_school_memberships WHERE teacher_id = p_user_id;
  DELETE FROM public.teacher_profiles WHERE id = p_user_id;
  DELETE FROM public.notifications WHERE recipient_id = p_user_id;
  DELETE FROM public.profiles WHERE id = p_user_id;
  DELETE FROM auth.users WHERE id = p_user_id;

  INSERT INTO public.audit_logs (school_id, actor_id, action, entity_type, entity_id, details)
  VALUES (
    NULL,
    v_actor_id,
    'super_admin_user_deleted',
    'profile',
    p_user_id,
    pg_catalog.jsonb_build_object('deleted_email', COALESCE(v_target.email, ''))
  );

  RETURN pg_catalog.jsonb_build_object('ok', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.super_admin_delete_user(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.super_admin_delete_user(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.super_admin_delete_user(uuid) TO authenticated;
