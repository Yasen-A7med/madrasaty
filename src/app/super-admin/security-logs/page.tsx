import { getAuditLogsAction, getSuperAdminConsoleData } from "@/application/schools/actions";
import { AuditLogsClient } from "@/components/super-admin/AuditLogsClient";
import { SuperAdminAccessNotice } from "@/components/super-admin/SuperAdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function SuperAdminSecurityLogsPage() {
  const [logsRes, consoleRes] = await Promise.all([
    getAuditLogsAction({ limit: 80 }),
    getSuperAdminConsoleData(),
  ]);

  if (!logsRes.ok) {
    return (
      <SuperAdminAccessNotice
        errorCode={logsRes.error.code}
        errorMessage={logsRes.error.message}
      />
    );
  }

  return (
    <AuditLogsClient
      initialLogs={logsRes.data.logs}
      schools={consoleRes.ok ? consoleRes.data.schools : []}
    />
  );
}
