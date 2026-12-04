-- 202612040019_sec12_session_meeting_links_and_qa_fixes.sql
-- 1. SEC-12: Split private online `meeting_url` out of `public.sessions` into a dedicated
--    `public.session_meeting_links` table with strict Postgres RLS (super_admin, same-school
--    school_admin, assigned session teacher, or confirmed/checked_in student for that session).
-- 2. QA-BUG-08: Fix `public.super_admin_delete_user` referencing non-existent `lecture_access`
--    instead of `lecture_access_grants` and decrement `sessions.booked_seats_count` when
--    deleting a student with active confirmed/checked_in bookings.

-- ---------------------------------------------------------------------------
-- 1. Dedicated `public.session_meeting_links` Table & Strict RLS (SEC-12)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.session_meeting_links (
  session_id uuid PRIMARY KEY REFERENCES public.sessions(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  meeting_url text NOT NULL CHECK (meeting_url ~ '^https://'),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_session_meeting_links_school_id
  ON public.session_meeting_links (school_id);

CREATE OR REPLACE TRIGGER trg_session_meeting_links_updated_at
  BEFORE UPDATE ON public.session_meeting_links
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

-- Backfill any existing online session links before removing `sessions.meeting_url`
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'sessions'
      AND column_name = 'meeting_url'
  ) THEN
    INSERT INTO public.session_meeting_links (session_id, school_id, meeting_url)
    SELECT s.id, s.school_id, pg_catalog.btrim(s.meeting_url)
    FROM public.sessions s
    WHERE s.meeting_url IS NOT NULL
      AND pg_catalog.btrim(s.meeting_url) ~ '^https://'
    ON CONFLICT (session_id) DO UPDATE
    SET meeting_url = EXCLUDED.meeting_url;
  END IF;
END $$;

ALTER TABLE public.session_meeting_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_meeting_links FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.session_meeting_links FROM anon, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.session_meeting_links TO authenticated;
GRANT ALL ON public.session_meeting_links TO service_role;

CREATE POLICY session_meeting_links_select_authorized
  ON public.session_meeting_links
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_super_admin())
    OR (
      (SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum
      AND school_id = (SELECT private.current_school_id())
    )
    OR EXISTS (
      SELECT 1
      FROM public.sessions s
      WHERE s.id = session_meeting_links.session_id
        AND s.teacher_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1
      FROM public.bookings b
      WHERE b.session_id = session_meeting_links.session_id
        AND b.student_id = (SELECT auth.uid())
        AND b.status IN (
          'confirmed'::public.booking_status_enum,
          'checked_in'::public.booking_status_enum
        )
    )
  );

CREATE POLICY session_meeting_links_insert_staff
  ON public.session_meeting_links
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.is_super_admin())
    OR (
      (SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum
      AND school_id = (SELECT private.current_school_id())
      AND EXISTS (
        SELECT 1
        FROM public.sessions s
        WHERE s.id = session_meeting_links.session_id
          AND s.school_id = session_meeting_links.school_id
      )
    )
    OR (
      (SELECT private.current_app_role()) = 'teacher'::public.user_role_enum
      AND (SELECT private.is_approved_teacher_for_school(session_meeting_links.school_id))
      AND EXISTS (
        SELECT 1
        FROM public.sessions s
        WHERE s.id = session_meeting_links.session_id
          AND s.school_id = session_meeting_links.school_id
          AND s.teacher_id = (SELECT auth.uid())
      )
    )
  );

CREATE POLICY session_meeting_links_update_staff
  ON public.session_meeting_links
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.is_super_admin())
    OR (
      (SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum
      AND school_id = (SELECT private.current_school_id())
    )
    OR EXISTS (
      SELECT 1
      FROM public.sessions s
      WHERE s.id = session_meeting_links.session_id
        AND s.teacher_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    (SELECT private.is_super_admin())
    OR (
      (SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum
      AND school_id = (SELECT private.current_school_id())
    )
    OR EXISTS (
      SELECT 1
      FROM public.sessions s
      WHERE s.id = session_meeting_links.session_id
        AND s.school_id = session_meeting_links.school_id
        AND s.teacher_id = (SELECT auth.uid())
    )
  );

CREATE POLICY session_meeting_links_delete_staff
  ON public.session_meeting_links
  FOR DELETE
  TO authenticated
  USING (
    (SELECT private.is_super_admin())
    OR (
      (SELECT private.current_app_role()) = 'school_admin'::public.user_role_enum
      AND school_id = (SELECT private.current_school_id())
    )
    OR EXISTS (
      SELECT 1
      FROM public.sessions s
      WHERE s.id = session_meeting_links.session_id
        AND s.teacher_id = (SELECT auth.uid())
    )
  );

-- Update session validation trigger so it no longer depends on `sessions.meeting_url`
CREATE OR REPLACE FUNCTION private.validate_session_tenant_and_capacity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hall record;
  v_teacher_approved boolean := false;
  v_subject record;
BEGIN
  IF NEW.delivery_mode = 'in_person' THEN
    IF NEW.hall_id IS NULL THEN
      RAISE EXCEPTION 'In-person sessions must specify an active school hall'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF NEW.hall_id IS NOT NULL THEN
    SELECT id, school_id, max_capacity, status
    INTO v_hall
    FROM public.halls
    WHERE id = NEW.hall_id;

    IF NOT FOUND OR v_hall.school_id <> NEW.school_id THEN
      RAISE EXCEPTION 'Session hall does not belong to the specified school'
        USING ERRCODE = '23514';
    END IF;

    IF (TG_OP = 'INSERT' OR NEW.hall_id IS DISTINCT FROM OLD.hall_id)
       AND v_hall.status <> 'active' THEN
      RAISE EXCEPTION 'Cannot schedule session in an inactive or maintenance hall'
        USING ERRCODE = '23514';
    END IF;

    IF NEW.delivery_mode = 'in_person' AND NEW.max_capacity > v_hall.max_capacity THEN
      RAISE EXCEPTION 'Session max_capacity (%) exceeds hall max_capacity (%)', NEW.max_capacity, v_hall.max_capacity
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.teacher_school_memberships tsm
      WHERE tsm.teacher_id = NEW.teacher_id
        AND tsm.school_id = NEW.school_id
        AND tsm.status = 'approved'
    ) OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = NEW.teacher_id
        AND p.is_active = true
        AND (
          (p.role = 'super_admin' AND pg_catalog.lower(COALESCE(p.email, '')) = 'ya3777250@gmail.com')
          OR (p.role = 'school_admin' AND p.school_id = NEW.school_id)
        )
    ) INTO v_teacher_approved;

    IF NOT v_teacher_approved THEN
      RAISE EXCEPTION 'Unapproved teachers cannot schedule sessions in this school'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT id, school_id, is_active
  INTO v_subject
  FROM public.subjects
  WHERE id = NEW.subject_id;

  IF NOT FOUND OR v_subject.school_id <> NEW.school_id THEN
    RAISE EXCEPTION 'Subject does not belong to the specified school'
      USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'INSERT' AND NOT v_subject.is_active THEN
    RAISE EXCEPTION 'Inactive subjects cannot be scheduled'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

-- Scrub and remove `meeting_url` from `public.sessions` and `public.session_series`
UPDATE public.session_series SET meeting_url = NULL WHERE meeting_url IS NOT NULL;
ALTER TABLE public.sessions DROP COLUMN IF EXISTS meeting_url;
ALTER TABLE public.session_series DROP COLUMN IF EXISTS meeting_url;

-- ---------------------------------------------------------------------------
-- 2. QA-BUG-08: Fix `public.super_admin_delete_user` (`lecture_access_grants`
--    + decrement affected `sessions.booked_seats_count` before deleting bookings)
-- ---------------------------------------------------------------------------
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
  v_affected record;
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

  -- Release confirmed/checked_in seats held by the deleted student so session occupancy stays exact
  FOR v_affected IN
    SELECT b.session_id, COUNT(*)::integer AS seats_held
    FROM public.bookings b
    WHERE b.student_id = p_user_id
      AND b.status IN ('confirmed'::public.booking_status_enum, 'checked_in'::public.booking_status_enum)
    GROUP BY b.session_id
  LOOP
    UPDATE public.sessions s
    SET booked_seats_count = GREATEST(s.booked_seats_count - v_affected.seats_held, 0),
        status = CASE
          WHEN s.status = 'full'::public.session_status_enum
            AND (s.max_capacity IS NULL OR GREATEST(s.booked_seats_count - v_affected.seats_held, 0) < s.max_capacity)
          THEN 'scheduled'::public.session_status_enum
          ELSE s.status
        END
    WHERE s.id = v_affected.session_id;
  END LOOP;

  UPDATE public.audit_logs SET actor_id = NULL WHERE actor_id = p_user_id;
  UPDATE public.teacher_profiles SET approved_by = NULL WHERE approved_by = p_user_id;
  UPDATE public.teacher_school_memberships SET approved_by = NULL WHERE approved_by = p_user_id;

  DELETE FROM public.lecture_access_grants WHERE user_id = p_user_id;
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
