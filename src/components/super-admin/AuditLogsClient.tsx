"use client";

import * as React from "react";
import { ScrollText, Search } from "lucide-react";
import type {
  AuditLogEntry,
  SuperAdminSchoolSummary,
} from "@/application/schools/actions";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { formatCairoDate, formatCairoTime } from "@/lib/formatters";

export interface AuditLogsClientProps {
  readonly initialLogs: readonly AuditLogEntry[];
  readonly schools: readonly SuperAdminSchoolSummary[];
}

export function AuditLogsClient({
  initialLogs,
  schools,
}: AuditLogsClientProps) {
  const [query, setQuery] = React.useState("");
  const [schoolFilter, setSchoolFilter] = React.useState("all");

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return initialLogs.filter((log) => {
      if (schoolFilter !== "all" && log.schoolId !== schoolFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.entityType.toLowerCase().includes(q) ||
        (log.actorNameAr?.toLowerCase().includes(q) ?? false) ||
        (log.schoolNameAr?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [initialLogs, query, schoolFilter]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">
          سجلات النظام والأمان
        </h1>
        <Badge variant="info" size="md">
          <ScrollText className="h-4 w-4" />
          <span>{filtered.length} سجل</span>
        </Badge>
      </div>

      <Card className="rounded-3xl">
        <CardHeader className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              type="search"
              placeholder="ابحث بالحدث أو المستخدم..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              startIcon={<Search className="h-4 w-4" />}
            />
          </div>
          <select
            value={schoolFilter}
            onChange={(e) => setSchoolFilter(e.target.value)}
            className="min-h-[48px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-base font-medium text-[var(--text-primary)]"
          >
            <option value="all">جميع المدارس</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nameAr}
              </option>
            ))}
          </select>
        </CardHeader>

        <CardContent className="flex flex-col gap-2.5">
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--text-muted)]">
              لا توجد سجلات مطابقة.
            </p>
          ) : (
            filtered.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)]/55 p-3.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="primary" size="sm">
                      {log.action}
                    </Badge>
                    <span className="text-xs font-semibold text-[var(--text-muted)]">
                      {log.entityType}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                    {log.actorNameAr || "النظام"}
                    {log.schoolNameAr ? ` · ${log.schoolNameAr}` : ""}
                  </p>
                </div>
                <span className="text-xs text-[var(--text-muted)] tabular-nums">
                  {formatCairoDate(log.createdAt)} · {formatCairoTime(log.createdAt)}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
