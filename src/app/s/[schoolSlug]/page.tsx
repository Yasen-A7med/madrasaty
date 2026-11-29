import { notFound, redirect } from "next/navigation";
import { getCurrentUserContext } from "@/application/auth/actions";
import { fetchSchoolBySlug } from "@/infrastructure/supabase/catalog";
import { createSupabaseServerClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

export interface SchoolGatewayPageProps {
  readonly params: Promise<{ readonly schoolSlug: string }>;
}

/**
 * Direct school portal router (/s/[schoolSlug]):
 * Removes the intermediate role-picker hub.
 * - Unauthenticated visitors are prompted to sign in and returned here afterward.
 * - Authenticated users jump straight to their dedicated role portal (Student, Teacher, or Admin).
 */
export default async function SchoolPortalRedirectPage({
  params,
}: SchoolGatewayPageProps) {
  const { schoolSlug } = await params;
  const supabase = await createSupabaseServerClient();

  const [school, userCtx] = await Promise.all([
    fetchSchoolBySlug(supabase, schoolSlug),
    getCurrentUserContext().catch(() => null),
  ]);

  if (!school) {
    notFound();
  }

  if (!userCtx) {
    redirect(`/login?next=${encodeURIComponent(`/s/${school.slug}`)}`);
  }

  if (userCtx.isSuperAdmin) {
    redirect(`/s/${school.slug}/admin`);
  }

  if (userCtx.role === "school_admin") {
    const targetSlug = userCtx.schoolSlug ?? school.slug;
    redirect(`/s/${targetSlug}/admin`);
  }

  if (userCtx.role === "teacher" || userCtx.role === "gate_scanner") {
    redirect(`/s/${school.slug}/teacher`);
  }

  // Student
  redirect(`/s/${school.slug}/student`);
}
