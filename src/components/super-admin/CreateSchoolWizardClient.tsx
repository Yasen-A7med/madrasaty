"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, CheckCircle2, Plus, Power } from "lucide-react";
import {
  createSchoolTenantAction,
  toggleSchoolStatusAction,
  type SuperAdminSchoolSummary,
} from "@/application/schools/actions";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";

export interface CreateSchoolWizardClientProps {
  readonly schools: readonly SuperAdminSchoolSummary[];
}

export function CreateSchoolWizardClient({
  schools,
}: CreateSchoolWizardClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [slug, setSlug] = React.useState("");
  const [nameAr, setNameAr] = React.useState("");
  const [nameEn, setNameEn] = React.useState("");
  const [governorate, setGovernorate] = React.useState("القاهرة");
  const [directorate, setDirectorate] = React.useState("");
  const [tenantType, setTenantType] = React.useState<"school" | "center">("school");
  const [saving, setSaving] = React.useState(false);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await createSchoolTenantAction({
        slug,
        nameAr,
        nameEn,
        governorate,
        directorate,
        tenantType,
        brandColorHex: "#011738",
        defaultBufferMinutes: 15,
      });

      if (!res.ok) {
        toast({ title: "تعذر الإنشاء", description: res.error.message, variant: "error" });
        return;
      }

      toast({
        title: "تم إنشاء المدرسة وتجهيز مناهج التعليم العام كاملة (ابتدائي - إعدادي - ثانوي) ✓",
        variant: "success",
      });
      setSlug("");
      setNameAr("");
      setNameEn("");
      setDirectorate("");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (school: SuperAdminSchoolSummary) => {
    setTogglingId(school.id);
    try {
      const res = await toggleSchoolStatusAction({
        schoolId: school.id,
        isActive: !school.isActive,
      });
      if (!res.ok) {
        toast({ title: "تعذر التحديث", description: res.error.message, variant: "error" });
        return;
      }
      toast({
        title: res.data.isActive ? "تم تفعيل المدرسة" : "تم إيقاف المدرسة مؤقتاً",
        variant: "success",
      });
      router.refresh();
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">
          إدارة المدارس
        </h1>
      </div>

      <Card className="rounded-3xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Plus className="h-5 w-5 text-[#C98718]" />
            <span>إضافة مدرسة أو سنتر جديد (كامل صفوف التعليم العام العربي تلقائياً)</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="اسم المدرسة / السنتر بالعربية"
              required
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              placeholder="اكتب الاسم الرسمي بالعربية"
              disabled={saving}
            />
            <Input
              label="الاسم بالإنجليزية"
              required
              dir="ltr"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              placeholder="Official school name in English"
              disabled={saving}
            />
            <Input
              label="المعرّف في الرابط (Slug)"
              required
              dir="ltr"
              value={slug}
              onChange={(e) =>
                setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
              }
              placeholder="school-slug"
              disabled={saving}
            />
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-[var(--text-primary)]">
                نوع الجهة
              </label>
              <select
                value={tenantType}
                onChange={(e) => setTenantType(e.target.value as "school" | "center")}
                className="min-h-[48px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-base font-medium text-[var(--text-primary)]"
                disabled={saving}
              >
                <option value="school">مدرسة رسمية</option>
                <option value="center">سنتر تعليمي</option>
              </select>
            </div>
            <Input
              label="المحافظة"
              required
              value={governorate}
              onChange={(e) => setGovernorate(e.target.value)}
              disabled={saving}
            />
            <Input
              label="الإدارة التعليمية"
              required
              value={directorate}
              onChange={(e) => setDirectorate(e.target.value)}
              placeholder="اكتب اسم الإدارة التعليمية"
              disabled={saving}
            />

            <div className="sm:col-span-2">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={saving}
                leftIcon={<CheckCircle2 className="h-5 w-5" />}
              >
                إنشاء المدرسة
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="rounded-3xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Building2 className="h-5 w-5 text-[#2563EB]" />
            <span>المدارس الحالية ({schools.length})</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {schools.map((school) => (
            <div
              key={school.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)]/55 p-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-bold text-[var(--text-primary)]">{school.nameAr}</p>
                  <Badge variant={school.isActive ? "success" : "neutral"} size="sm">
                    {school.isActive ? "مفعّلة" : "متوقفة"}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  /s/{school.slug} · {school.governorate} · {school.directorate}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/s/${school.slug}/admin`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  فتح الإدارة
                </Link>
                <Button
                  type="button"
                  variant={school.isActive ? "outline" : "emerald"}
                  size="sm"
                  loading={togglingId === school.id}
                  onClick={() => handleToggle(school)}
                  leftIcon={<Power className="h-4 w-4" />}
                >
                  {school.isActive ? "تعطيل" : "تفعيل"}
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
