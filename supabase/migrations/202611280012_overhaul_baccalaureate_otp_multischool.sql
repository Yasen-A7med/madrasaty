-- Migration 202611280012: Strict 2nd Secondary Baccalaureate, Email OTP + Full Registration,
-- Multi-School Teacher Memberships, Link-Only Lectures, Unlimited Online Sessions,
-- Flexible Attendance Reset (Zero Deductions), and Removal of Print/Finance/Super-Admin.

-- 1. Restrict Platform Strictly to 2nd Secondary Baccalaureate (SEC_2_BACC)
UPDATE public.academic_tracks
SET is_active = false
WHERE grade_id IN (SELECT id FROM public.academic_grades WHERE code <> 'SEC_2_BACC');

UPDATE public.subjects
SET is_active = false
WHERE grade_id IN (SELECT id FROM public.academic_grades WHERE code <> 'SEC_2_BACC');

UPDATE public.academic_grades
SET is_active = false
WHERE code <> 'SEC_2_BACC';

UPDATE public.academic_grades
SET name_ar = 'الصف الثاني الثانوي (نظام البكالوريا)',
    name_en = '2nd Secondary Baccalaureate',
    sort_order = 1,
    is_active = true
WHERE code = 'SEC_2_BACC';

-- 2. Disable super_admin globally & lock Print Shop / Finance / Deductions
CREATE OR REPLACE FUNCTION private.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT false;
$$;

UPDATE public.profiles
SET is_active = false
WHERE role = 'super_admin';

ALTER POLICY print_partners_select_auth ON public.print_partners USING (false);
ALTER POLICY print_partners_manage_admin ON public.print_partners USING (false) WITH CHECK (false);
ALTER POLICY print_orders_select_auth ON public.print_orders USING (false);
ALTER POLICY print_orders_insert_teacher ON public.print_orders WITH CHECK (false);
ALTER POLICY print_orders_update_auth ON public.print_orders USING (false) WITH CHECK (false);

ALTER POLICY notifications_select_authenticated ON public.notifications
  USING (recipient_id = (SELECT auth.uid()));

UPDATE public.notifications
SET type = 'system'
WHERE type NOT IN (
  'booking_confirmed', 'waitlist_joined', 'waitlist_promoted',
  'session_cancelled', 'session_reminder', 'checkin_confirmed',
  'teacher_approved', 'teacher_rejected', 'teacher_applied',
  'hall_reallocated', 'system'
);

ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS notifications_type_chk;

ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_type_chk CHECK (
    type IN (
      'booking_confirmed', 'waitlist_joined', 'waitlist_promoted',
      'session_cancelled', 'session_reminder', 'checkin_confirmed',
      'teacher_approved', 'teacher_rejected', 'teacher_applied',
      'hall_reallocated', 'system'
    )
  );

UPDATE public.bookings
SET attendance_flag = 'absent'
WHERE attendance_flag = 'absent_deducted';

ALTER TABLE public.bookings
  DROP CONSTRAINT IF EXISTS bookings_attendance_flag_chk;

ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_attendance_flag_chk
  CHECK (attendance_flag IN ('on_time', 'late', 'absent'));

ALTER TABLE public.lecture_media
  DROP CONSTRAINT IF EXISTS lecture_media_link_required_chk;

ALTER TABLE public.lecture_media
  ADD CONSTRAINT lecture_media_link_required_chk
  CHECK (external_video_url IS NOT NULL AND external_video_url ~* '^https://');

-- 3. Unlimited Capacity (NULL) on Online Sessions
ALTER TABLE public.sessions
  ALTER COLUMN max_capacity DROP NOT NULL;

ALTER TABLE public.sessions
  DROP CONSTRAINT IF EXISTS sessions_capacity_bounds_chk,
  DROP CONSTRAINT IF EXISTS sessions_booked_bounds_chk;

ALTER TABLE public.sessions
  ADD CONSTRAINT sessions_capacity_bounds_chk CHECK (
    (
      delivery_mode = 'online'
      AND (max_capacity IS NULL OR (max_capacity >= 1 AND max_capacity <= 100000))
    )
    OR (
      delivery_mode = 'in_person'
      AND max_capacity IS NOT NULL
      AND max_capacity >= 10
      AND max_capacity <= 500
    )
  );

ALTER TABLE public.sessions
  ADD CONSTRAINT sessions_booked_bounds_chk CHECK (
    booked_seats_count >= 0
    AND (max_capacity IS NULL OR booked_seats_count <= max_capacity)
  );

-- 4. Profiles Email + Multi-School Teacher Memberships Table
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email text;

UPDATE public.profiles p
SET email = u.email
FROM auth.users u
WHERE u.id = p.id
  AND (p.email IS NULL OR pg_catalog.btrim(p.email) = '');

ALTER TABLE public.teacher_profiles
  ALTER COLUMN school_id DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'teacher_profiles_teacher_code_key'
  ) THEN
    ALTER TABLE public.teacher_profiles
      ADD CONSTRAINT teacher_profiles_teacher_code_key UNIQUE (teacher_code);
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.teacher_school_memberships (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  application_note_ar text,
  rejection_reason_ar text,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT teacher_school_memberships_unique_pair UNIQUE (teacher_id, school_id)
);

CREATE INDEX IF NOT EXISTS idx_tsm_school_status
  ON public.teacher_school_memberships (school_id, status);

CREATE INDEX IF NOT EXISTS idx_tsm_teacher_status
  ON public.teacher_school_memberships (teacher_id, status);

INSERT INTO public.teacher_school_memberships (
  teacher_id, school_id, status, rejection_reason_ar, approved_by, approved_at
)
SELECT
  tp.id, tp.school_id,
  CASE
    WHEN tp.is_approved OR tp.approval_status = 'approved' THEN 'approved'
    WHEN tp.approval_status = 'rejected' THEN 'rejected'
    ELSE 'pending'
  END,
  tp.rejection_reason_ar, tp.approved_by, tp.approved_at
FROM public.teacher_profiles tp
WHERE tp.school_id IS NOT NULL
ON CONFLICT (teacher_id, school_id) DO NOTHING;

ALTER TABLE public.teacher_school_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_school_memberships FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.teacher_school_memberships FROM anon, public;
GRANT SELECT, INSERT, UPDATE ON public.teacher_school_memberships TO authenticated;
