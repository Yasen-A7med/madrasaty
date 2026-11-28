"use server";

import { z } from "zod";
import { canAdministerSchool } from "@/application/auth/guards";
import { err, ok, type ActionResult } from "@/domain/common/result";
import { GRADE_CODES } from "@/domain/academic/schemas";
import {
  createSupabaseServerClient,
  getAuthenticatedUser,
} from "@/infrastructure/supabase/server";

const schoolSlugSchema = z.string().trim().min(1).max(80);

export interface SchoolAdminDashboardData {
  readonly school: {
    readonly id: string;
    readonly nameAr: string;
    readonly slug: string;
    readonly isActive: boolean;
    readonly tenantType: "school" | "center";
  };
  readonly stats: {
    readonly totalStudents: number;
    readonly totalTeachers: number;
    readonly pendingTeachersCount: number;
    readonly totalHalls: number;
    readonly activeSessionsCount: number;
  };
}

/**
 * Loads School Coordinator Overview metrics scoped strictly to 2nd Secondary Baccalaureate.
 */
export async function getSchoolAdminDashboardData(
  schoolSlug: string
): Promise<ActionResult<SchoolAdminDashboardData>> {
  const parsedSlug = schoolSlugSchema.safeParse(schoolSlug);
  if (!parsedSlug.success) {
    return err("VALIDATION_ERROR", "معرّف المدرسة غير صالح.");
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return err("UNAUTHORIZED", "يرجى تسجيل الدخول بحساب إدارة المدرسة.");
  }

  const supabase = await createSupabaseServerClient();
  const { data: school } = await supabase
    .from("schools")
    .select("id, name_ar, slug, is_active, tenant_type")
    .eq("slug", parsedSlug.data)
    .eq("is_active", true)
    .maybeSingle();

  if (!school) {
    return err("NOT_FOUND", "المدرسة غير موجودة.");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, school_id, email, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!canAdministerSchool(profile, school.id)) {
    return err("FORBIDDEN", "هذه اللوحة مخصصة لمدير المدرسة فقط.");
  }

  const [baccGradeRes, hallsRes, approvedMemRes, pendingMemRes, sessionsRes] =
    await Promise.all([
      supabase
        .from("academic_grades")
        .select("id")
        .eq("school_id", school.id)
        .eq("code", GRADE_CODES.SEC_2_BACC)
        .eq("is_active", true)
        .maybeSingle(),
      supabase
        .from("halls")
        .select("id", { count: "exact", head: true })
        .eq("school_id", school.id)
        .eq("status", "active"),
      supabase
        .from("teacher_school_memberships")
        .select("id", { count: "exact", head: true })
        .eq("school_id", school.id)
        .eq("status", "approved"),
      supabase
        .from("teacher_school_memberships")
        .select("id", { count: "exact", head: true })
        .eq("school_id", school.id)
        .eq("status", "pending"),
      supabase
        .from("sessions")
        .select("id", { count: "exact", head: true })
        .eq("school_id", school.id)
        .in("status", ["scheduled", "full", "ongoing"]),
    ]);

  let totalStudents = 0;
  if (baccGradeRes.data) {
    const { count } = await supabase
      .from("student_enrollments")
      .select("id", { count: "exact", head: true })
      .eq("school_id", school.id)
      .eq("grade_id", baccGradeRes.data.id)
      .eq("is_active", true);
    totalStudents = count ?? 0;
  }

  return ok({
    school: {
      id: school.id,
      nameAr: school.name_ar,
      slug: school.slug,
      isActive: school.is_active,
      tenantType: school.tenant_type === "center" ? "center" : "school",
    },
    stats: {
      totalStudents,
      totalTeachers: approvedMemRes.count ?? 0,
      pendingTeachersCount: pendingMemRes.count ?? 0,
      totalHalls: hallsRes.count ?? 0,
      activeSessionsCount: sessionsRes.count ?? 0,
    },
  });
}
