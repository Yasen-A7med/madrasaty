-- 202612070023_fix_privilege_trigger_security_invoker.sql
-- Critical Security Fix:
-- `private.protect_profile_privilege_columns()` and `private.protect_teacher_approval()`
-- were previously declared SECURITY DEFINER, causing `current_user` inside the trigger
-- to always evaluate to 'postgres' and bypass all privilege-column checks on direct
-- authenticated PostgREST UPDATE requests.
--
-- Switching both trigger functions to SECURITY INVOKER ensures:
--   1. Direct PostgREST UPDATEs from `authenticated` / `anon` see `current_user = 'authenticated'`
--      and are strictly blocked from modifying `role`, `school_id`, `email`, `is_active`,
--      `is_approved`, `approval_status`, `approved_by`, `approved_at`, or `teacher_code`.
--   2. Trusted SECURITY DEFINER RPCs (`complete_student_onboarding`, `convert_student_to_teacher`,
--      `super_admin_update_user_role`, `review_teacher_membership`) and `service_role` / `postgres`
--      run with `current_user IN ('postgres', 'supabase_admin', 'service_role')` and continue
--      executing controlled state transitions cleanly.

CREATE OR REPLACE FUNCTION private.protect_profile_privilege_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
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

  IF (SELECT private.is_super_admin()) THEN
    RETURN NEW;
  END IF;

  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated profile modification is not permitted'
      USING ERRCODE = '42501';
  END IF;

  v_caller_role := (SELECT private.current_app_role());
  v_caller_school_id := (SELECT private.current_school_id());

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

CREATE OR REPLACE FUNCTION private.protect_teacher_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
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

  IF (SELECT private.is_super_admin()) THEN
    RETURN NEW;
  END IF;

  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated teacher profile modification is not permitted'
      USING ERRCODE = '42501';
  END IF;

  v_caller_role := (SELECT private.current_app_role());
  v_caller_school_id := (SELECT private.current_school_id());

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
