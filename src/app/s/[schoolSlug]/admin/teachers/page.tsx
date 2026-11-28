import { getSchoolAdminTeachersManagementData } from "@/application/teacher-portal/actions";
import {
  AdminAccessNotice,
  AdminPortalNav,
} from "@/components/admin/AdminOverviewClient";
import { TeachersApprovalClient } from "@/components/admin/TeachersApprovalClient";

export const dynamic = "force-dynamic";

export interface SchoolAdminTeachersPageProps {
  readonly params: Promise<{ readonly schoolSlug: string }>;
}

export default async function SchoolAdminTeachersPage({
  params,
}: SchoolAdminTeachersPageProps) {
  const { schoolSlug } = await params;
  const result = await getSchoolAdminTeachersManagementData(schoolSlug);

  if (!result.ok) {
    return (
      <AdminAccessNotice
        schoolSlug={schoolSlug}
        errorCode={result.error.code}
        errorMessage={result.error.message}
      />
    );
  }

  return (
    <div>
      <AdminPortalNav
        schoolSlug={schoolSlug}
        pendingCount={result.data.pendingRequests.length}
      />
      <TeachersApprovalClient data={result.data} />
    </div>
  );
}
