import type { UserRole } from "@/infrastructure/supabase/database.types";

/**
 * Exclusive platform owner account permitted to hold the super_admin role.
 */
export const EXCLUSIVE_SUPER_ADMIN_EMAIL = "ya3777250@gmail.com" as const;

export interface ProfileAccessSubject {
  readonly role?: UserRole | string | null;
  readonly is_active?: boolean | null;
  readonly email?: string | null;
  readonly school_id?: string | null;
}

/**
 * Verifies whether a profile belongs strictly to the active platform Super Admin account.
 */
export function isVerifiedSuperAdmin(
  profile: ProfileAccessSubject | null | undefined
): boolean {
  if (!profile || profile.is_active !== true) {
    return false;
  }
  return (
    profile.role === "super_admin" &&
    profile.email?.trim().toLowerCase() === EXCLUSIVE_SUPER_ADMIN_EMAIL
  );
}

/**
 * Checks whether the profile is authorized to administer a specific school
 * (either that school's active school_admin or the exclusive platform Super Admin).
 */
export function canAdministerSchool(
  profile: ProfileAccessSubject | null | undefined,
  schoolId: string
): boolean {
  if (!profile || profile.is_active !== true) {
    return false;
  }
  if (isVerifiedSuperAdmin(profile)) {
    return true;
  }
  return profile.role === "school_admin" && profile.school_id === schoolId;
}
