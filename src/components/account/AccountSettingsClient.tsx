"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  Save,
  School,
  ShieldCheck,
  User,
} from "lucide-react";
import {
  updateAccountPasswordAction,
  updateAccountSettingsAction,
  type AccountSettingsData,
} from "@/application/account/actions";
import { AcademicCascadePicker } from "@/components/academic/AcademicCascadePicker";
import { ConvertToTeacherButton } from "@/components/account/ConvertToTeacherButton";
import { MotionReveal } from "@/components/motion/MotionPrimitives";
import { TeacherSubjectGradePicker } from "@/components/teacher/TeacherSubjectGradePicker";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { getUserRoleLabel } from "@/lib/formatters";

export interface AccountSettingsClientProps {
  readonly data: AccountSettingsData;
  readonly isInitialSetup?: boolean;
}

/**
 * Unified Account Settings workspace: edit Full Name, Phone, Baccalaureate School & Track (+2nd language),
 * teacher bio/qualifications, or change Password directly in DB & Supabase Auth.
 */
export function AccountSettingsClient({
  data,
  isInitialSetup = false,
}: AccountSettingsClientProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [fullName, setFullName] = React.useState(data.fullName);
  const [phone, setPhone] = React.useState(data.phone ?? "");
  const [schoolId, setSchoolId] = React.useState(
    data.schoolId ?? data.schoolsCatalog[0]?.id ?? ""
  );

  const activeSchool = React.useMemo(
    () =>
      data.schoolsCatalog.find((s) => s.id === schoolId) ??
      data.schoolsCatalog[0] ??
      null,
    [data.schoolsCatalog, schoolId]
  );

  const initialGrade =
    activeSchool?.grades.find((g) => g.id === data.gradeId) ??
    activeSchool?.grades.find((g) => g.tracks.some((t) => t.id === data.trackId)) ??
    activeSchool?.grades.find((g) => g.code === "SEC_2_BACC") ??
    activeSchool?.grades[0] ??
    null;

  const [selectedGradeId, setGradeId] = React.useState(initialGrade?.id ?? "");
  const activeGrade = React.useMemo(
    () =>
      activeSchool?.grades.find((g) => g.id === selectedGradeId) ??
      activeSchool?.grades.find((g) => g.code === "SEC_2_BACC") ??
      activeSchool?.grades[0] ??
      null,
    [activeSchool, selectedGradeId]
  );
  const gradeId = activeGrade?.id ?? "";

  const [selectedTrackId, setTrackId] = React.useState(
    data.trackId ?? initialGrade?.tracks[0]?.id ?? ""
  );

  const activeTrack = React.useMemo(
    () =>
      activeGrade?.tracks.find((t) => t.id === selectedTrackId) ??
      activeGrade?.tracks[0] ??
      null,
    [activeGrade, selectedTrackId]
  );
  const trackId = activeTrack?.id ?? "";

  const [selectedElectiveId, setElectiveId] = React.useState(
    data.selectedElectiveSubjectId ?? ""
  );
  const electiveId = React.useMemo(() => {
    if (!activeTrack || activeTrack.electives.length === 0) return "";
    return (
      activeTrack.electives.find((e) => e.id === selectedElectiveId)?.id ??
      activeTrack.electives[0]?.id ??
      ""
    );
  }, [activeTrack, selectedElectiveId]);

  const [specialtyAr, setSpecialtyAr] = React.useState(
    data.teacherProfile?.specialtyAr ?? ""
  );
  const [qualificationsAr, setQualificationsAr] = React.useState(
    data.teacherProfile?.qualificationsAr ?? ""
  );
  const [experienceYears, setExperienceYears] = React.useState(
    String(data.teacherProfile?.experienceYears ?? 0)
  );
  const [bioAr, setBioAr] = React.useState(data.teacherProfile?.bioAr ?? "");
  const [whatsappPhone, setWhatsappPhone] = React.useState(
    data.teacherProfile?.whatsappPhone ?? data.phone ?? ""
  );
  const [teachingSubjects, setTeachingSubjects] = React.useState<string[]>(
    data.teacherProfile?.teachingSubjects
      ? [...data.teacherProfile.teachingSubjects]
      : data.teacherProfile?.specialtyAr
        ? [data.teacherProfile.specialtyAr]
        : []
  );
  const [teachingGrades, setTeachingGrades] = React.useState<string[]>(
    data.teacherProfile?.teachingGrades ? [...data.teacherProfile.teachingGrades] : []
  );

  const [savingProfile, setSavingProfile] = React.useState(false);
  const [profileError, setProfileError] = React.useState<string | null>(null);

  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPass, setShowPass] = React.useState(false);
  const [savingPassword, setSavingPassword] = React.useState(false);
  const [passwordError, setPasswordError] = React.useState<string | null>(null);

  const portalHref = (() => {
    if (data.role === "super_admin") return "/super-admin";
    if (data.role === "teacher") return "/teacher";
    if (data.role === "school_admin" && data.schoolSlug) {
      return `/s/${data.schoolSlug}/admin`;
    }
    if (data.schoolSlug) return `/s/${data.schoolSlug}/student`;
    return "/";
  })();

  const handleSaveProfile = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProfileError(null);
    setSavingProfile(true);
    try {
      const res = await updateAccountSettingsAction({
        fullName,
        phone: phone.trim() || null,
        schoolId: data.role === "student" ? schoolId : data.schoolId,
        gradeId: data.role === "student" ? gradeId : null,
        trackId: data.role === "student" ? trackId : null,
        selectedElectiveSubjectId:
          data.role === "student" && activeTrack && activeTrack.electives.length > 0
            ? electiveId
            : null,
        specialtyAr: data.role === "teacher" ? specialtyAr : null,
        qualificationsAr: data.role === "teacher" ? qualificationsAr : null,
        experienceYears:
          data.role === "teacher" ? Number(experienceYears) || 0 : undefined,
        bioAr: data.role === "teacher" ? bioAr.trim() || null : undefined,
        whatsappPhone:
          data.role === "teacher" ? whatsappPhone.trim() || null : undefined,
        teachingSubjects: data.role === "teacher" ? teachingSubjects : undefined,
        teachingGrades: data.role === "teacher" ? teachingGrades : undefined,
      });

      if (!res.ok) {
        setProfileError(res.error.message);
        return;
      }

      toast({
        title: "تم حفظ إعدادات الحساب بنجاح ✓",
        description: "تم تحديث بياناتك في قاعدة البيانات.",
        variant: "success",
      });

      if (isInitialSetup && res.data.schoolSlug) {
        router.push(`/s/${res.data.schoolSlug}/student`);
      } else {
        router.refresh();
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPasswordError(null);
    setSavingPassword(true);
    try {
      const res = await updateAccountPasswordAction({
        newPassword,
        confirmPassword,
      });
      if (!res.ok) {
        setPasswordError(res.error.message);
        return;
      }
      setNewPassword("");
      setConfirmPassword("");
      toast({
        title: "تم تحديث كلمة المرور ✓",
        description: "يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.",
        variant: "success",
      });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <MotionReveal className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="primary" size="md">
              {getUserRoleLabel(data.role, "ar")}
            </Badge>
            <Badge variant="gold" size="md">
              <GraduationCap className="h-3.5 w-3.5" />
              <span>
                {data.role === "teacher"
                  ? data.teacherProfile?.teacherCode
                    ? `كود المعلم: ${data.teacherProfile.teacherCode}`
                    : "بوابة المعلم"
                  : activeGrade?.nameAr ?? "التعليم العام المصري"}
              </span>
            </Badge>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-[#011738] dark:text-white sm:text-3xl">
            إعدادات الحساب
          </h1>
        </div>

        <Link
          href={portalHref}
          className={buttonVariants({ variant: "outline", size: "md" })}
        >
          <span>رجوع</span>
          <ArrowLeft className="h-4 w-4" />
        </Link>
      </MotionReveal>

      {isInitialSetup && (
        <div className="flex items-start gap-3 rounded-2xl border border-[#C98718]/40 bg-[#E9F1FD] p-4 text-sm font-semibold text-[#011738] dark:border-[#E6A82A]/40 dark:bg-[#081E42] dark:text-[#F8C647]">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#C98718] dark:text-[#F8C647]" />
          <span>
            خطوة واحدة قبل حجز حصصك: اختر المدرسة والمرحلة والصف الدراسي ثم اضغط «حفظ التعديلات».
          </span>
        </div>
      )}

      {/* Profile & Academic Track Form */}
      <Card className="p-6 sm:p-8">
        <div className="mb-5 flex items-center gap-2.5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF5FF] text-[#2563EB] dark:bg-blue-500/15 dark:text-cyan-300">
            <User className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
              البيانات الشخصية
            </h2>
          </div>
        </div>

        {profileError && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm font-semibold text-red-800 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{profileError}</span>
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="الاسم الكامل"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              startIcon={<User className="h-5 w-5" />}
            />

            <Input
              label="رقم الهاتف المصري"
              dir="ltr"
              inputMode="numeric"
              placeholder="01012345678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              startIcon={<Phone className="h-5 w-5" />}
            />
          </div>

          <Input
            label="البريد الإلكتروني المسجل"
            dir="ltr"
            value={data.email}
            readOnly
            disabled
            startIcon={<Mail className="h-5 w-5" />}
          />

          {data.role === "student" && (
            <>
              <div className="flex flex-col gap-1.5">
                <label className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
                  <School className="h-4 w-4 text-[#2563EB]" />
                  <span>المدرسة</span>
                </label>
                <select
                  value={schoolId}
                  onChange={(e) => setSchoolId(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-sm font-semibold text-[var(--text-primary)]"
                >
                  {data.schoolsCatalog.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nameAr} — {s.governorate}
                    </option>
                  ))}
                </select>
              </div>

              {activeSchool && (
                <AcademicCascadePicker
                  grades={activeSchool.grades}
                  selectedGradeId={gradeId}
                  selectedTrackId={trackId}
                  selectedElectiveSubjectId={electiveId}
                  onChange={(next) => {
                    setGradeId(next.gradeId);
                    setTrackId(next.trackId);
                    setElectiveId(next.selectedElectiveSubjectId);
                  }}
                />
              )}
            </>
          )}

          {data.role === "teacher" && (
            <div className="flex flex-col gap-4 pt-1">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  label="التخصص الرئيسي"
                  value={specialtyAr}
                  onChange={(e) => setSpecialtyAr(e.target.value)}
                />
                <Input
                  label="المؤهل العلمي"
                  value={qualificationsAr}
                  onChange={(e) => setQualificationsAr(e.target.value)}
                />
                <Input
                  label="سنوات الخبرة"
                  type="number"
                  dir="ltr"
                  min={0}
                  max={50}
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                />
                <Input
                  label="واتساب التواصل (يظهر في صفحتك)"
                  dir="ltr"
                  inputMode="numeric"
                  placeholder="01012345678"
                  value={whatsappPhone}
                  onChange={(e) => setWhatsappPhone(e.target.value)}
                  startIcon={<MessageCircle className="h-4 w-4" />}
                />
              </div>

              <Input
                label="نبذة مختصرة للطلاب"
                placeholder="ملخص خبرتك وطريقتك في الشرح..."
                value={bioAr}
                onChange={(e) => setBioAr(e.target.value)}
              />

              <TeacherSubjectGradePicker
                compact
                selectedSubjects={teachingSubjects}
                selectedGrades={teachingGrades}
                onChangeSubjects={setTeachingSubjects}
                onChangeGrades={setTeachingGrades}
              />

              {data.teacherProfile?.teacherCode && (
                <div className="flex justify-start">
                  <Link
                    href={`/teachers/${data.teacherProfile.teacherCode}`}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>معاينة صفحتي العامة ({data.teacherProfile.teacherCode})</span>
                  </Link>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={savingProfile}
              leftIcon={<Save className="h-5 w-5" />}
            >
              حفظ التعديلات
            </Button>
          </div>
        </form>
      </Card>

      {/* Password & Security Section */}
      <Card className="p-6 sm:p-8">
        <div className="mb-5 flex items-center gap-2.5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
              تغيير كلمة المرور والأمان
            </h2>
            <p className="sr-only">تغيير كلمة المرور</p>
          </div>
        </div>

        {passwordError && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm font-semibold text-red-800 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{passwordError}</span>
          </div>
        )}

        <form onSubmit={handleSavePassword} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="كلمة المرور الجديدة"
            type={showPass ? "text" : "password"}
            dir="ltr"
            required
            minLength={8}
            placeholder="••••••••"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            startIcon={<Lock className="h-5 w-5" />}
            endAdornment={
              <button
                type="button"
                onClick={() => setShowPass((prev) => !prev)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)]"
                aria-label={showPass ? "إخفاء" : "إظهار"}
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          />

          <Input
            label="تأكيد كلمة المرور الجديدة"
            type={showPass ? "text" : "password"}
            dir="ltr"
            required
            minLength={8}
            placeholder="••••••••"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            startIcon={<KeyRound className="h-5 w-5" />}
          />

          <div className="flex justify-end sm:col-span-2">
            <Button
              type="submit"
              variant="emerald"
              size="md"
              loading={savingPassword}
              leftIcon={<KeyRound className="h-4 w-4" />}
            >
              تحديث كلمة المرور
            </Button>
          </div>
        </form>
      </Card>

      {data.role === "student" && <ConvertToTeacherButton />}
    </div>
  );
}
