import { getSuperAdminUsersData } from "@/application/schools/actions";
import { SuperAdminAccessNotice } from "@/components/super-admin/SuperAdminDashboardClient";
import { SuperAdminUsersClient } from "@/components/super-admin/SuperAdminUsersClient";

export const dynamic = "force-dynamic";

export default async function SuperAdminUsersPage() {
  const result = await getSuperAdminUsersData();

  if (!result.ok) {
    return (
      <SuperAdminAccessNotice
        errorCode={result.error.code}
        errorMessage={result.error.message}
      />
    );
  }

  return <SuperAdminUsersClient data={result.data} />;
}
