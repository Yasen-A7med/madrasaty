"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Infinity as InfinityIcon,
  Laptop,
  Lock,
  MapPin,
  Plus,
  Repeat,
} from "lucide-react";
import {
  createSessionAction,
  createSessionSeriesAction,
  type TeacherConsoleData,
} from "@/application/sessions/actions";
import { MotionReveal } from "@/components/motion/MotionPrimitives";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, SelectInput } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { doBufferedSessionsOverlap } from "@/domain/booking/time-slots";
import { formatArabicNumber } from "@/lib/formatters";
import { cn } from "@/lib/utils";

const SLOT_PRESET_TIMES = [
  "09:00",
  "11:00",
  "13:00",
  "15:00",
  "17:00",
  "19:00",
  "21:00",
] as const;

const DURATION_OPTIONS = [60, 90, 120, 150] as const;

function getTodayCairoKey(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
  }).format(new Date());
}

function buildQuickUpcomingDays(days = 7): readonly {
  readonly dateKey: string;
  readonly label: string;
  readonly weekday: string;
}[] {
  const list: { dateKey: string; label: string; weekday: string }[] = [];
  const now = new Date();
  for (let i = 0; i < days; i++) {
    const d = new Date(now.getTime() + i * 86_400_000);
    const key = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Cairo",
    }).format(d);
    const label = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
      timeZone: "Africa/Cairo",
      day: "numeric",
      month: "short",
    }).format(d);
    const weekday =
      i === 0
        ? "اليوم"
        : i === 1
          ? "غداً"
          : new Intl.DateTimeFormat("ar-EG", {
              timeZone: "Africa/Cairo",
              weekday: "short",
            }).format(d);
    list.push({ dateKey: key, label, weekday });
  }
  return list;
}

function makeCairoIsoFromDateAndTime(dateKey: string, timeHHMM: string): string {
  const normalized = /^\d{2}:\d{2}$/.test(timeHHMM) ? timeHHMM : "15:00";
  return `${dateKey}T${normalized}:00+02:00`;
}

export interface CalHallBookingGridProps {
  readonly schoolSlug: string;
  readonly data: TeacherConsoleData;
}

/**
 * Smart Hall & Online Session Scheduler (Requirements 9 & 10):
 * - Unlimited future calendar dates via native date picker (ZERO 7/14-day cap) + custom start time.
 * - Online sessions default to UNLIMITED student capacity (maxCapacity = null) with optional custom cap toggle.
 * - Clean UI free of price/VAT split noise.
 */
export function CalHallBookingGrid({
  schoolSlug,
  data,
}: CalHallBookingGridProps) {
  const router = useRouter();
  const { toast } = useToast();

  const todayKey = React.useMemo(() => getTodayCairoKey(), []);
  const quickDays = React.useMemo(() => buildQuickUpcomingDays(7), []);
  const tomorrowKey = quickDays[1]?.dateKey ?? todayKey;

  const [deliveryMode, setDeliveryMode] = React.useState<"in_person" | "online">("in_person");
  const [selectedDayKey, setSelectedDayKey] = React.useState(tomorrowKey);
  const [selectedTime, setSelectedTime] = React.useState("15:00");
  const [selectedHallId, setSelectedHallId] = React.useState(data.halls[0]?.id ?? "");
  const [subjectId, setSubjectId] = React.useState(data.subjects[0]?.id ?? "");
  const [titleAr, setTitleAr] = React.useState("");
  const [durationMinutes, setDurationMinutes] = React.useState<number>(90);

  // Online capacity control: Unlimited (null) by default
  const [unlimitedOnline, setUnlimitedOnline] = React.useState(true);
  const [maxCapacity, setMaxCapacity] = React.useState<number>(
    data.halls[0]?.maxCapacity ?? 30
  );
  const [meetingUrl, setMeetingUrl] = React.useState("");

  const [isWeeklySeries, setIsWeeklySeries] = React.useState(false);
  const [recurrenceWeeks, setRecurrenceWeeks] = React.useState(4);
  const [submitting, setSubmitting] = React.useState(false);
  const [conflictHint, setConflictHint] = React.useState<{
    readonly message: string;
    readonly nextFreeSlotIso: string | null;
    readonly alternativeHallCode: string | null;
  } | null>(null);

  const selectedHall = data.halls.find((h) => h.id === selectedHallId);

  const checkSlotStatus = (timeHHMM: string) => {
    const startIso = makeCairoIsoFromDateAndTime(selectedDayKey, timeHHMM);
    const start = new Date(startIso);
    const end = new Date(start.getTime() + durationMinutes * 60_000);

    if (deliveryMode === "online") {
      const teacherConflict = data.sessions.find(
        (s) =>
          s.isOwnSession &&
          doBufferedSessionsOverlap(
            { startsAt: start, endsAt: end, bufferMinutes: 0 },
            { startsAt: s.startsAt, endsAt: s.endsAt, bufferMinutes: 0 }
          )
      );
      if (teacherConflict) {
        return {
          occupied: true,
          reason: `لديك حصة أخرى (${teacherConflict.subjectNameAr})`,
        };
      }
      return { occupied: false, reason: null };
    }

    if (!selectedHallId) return { occupied: false, reason: null };

    const conflict = data.sessions.find(
      (s) =>
        s.hallId === selectedHallId &&
        doBufferedSessionsOverlap(
          { startsAt: start, endsAt: end, bufferMinutes: 15 },
          {
            startsAt: s.startsAt,
            endsAt: s.endsAt,
            bufferMinutes: s.bufferMinutes,
          }
        )
    );

    return conflict
      ? {
          occupied: true,
          reason: conflict.isOwnSession
            ? `حجزك: ${conflict.subjectNameAr}`
            : `محجوز (${conflict.subjectNameAr})`,
        }
      : { occupied: false, reason: null };
  };

  const handleBook = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!subjectId) return;

    const startsAtIso = makeCairoIsoFromDateAndTime(selectedDayKey, selectedTime);
    const resolvedTitle =
      titleAr.trim() ||
      `مراجعة ${data.subjects.find((s) => s.id === subjectId)?.nameAr ?? "المادة"}`;

    const resolvedCapacity =
      deliveryMode === "online"
        ? unlimitedOnline
          ? null
          : Math.max(1, maxCapacity)
        : Math.max(10, Math.min(500, maxCapacity));

    setConflictHint(null);
    setSubmitting(true);

    try {
      const result = isWeeklySeries
        ? await createSessionSeriesAction({
            schoolSlug,
            hallId: deliveryMode === "online" ? null : selectedHallId,
            subjectId,
            titleAr: resolvedTitle,
            startsAtIso,
            durationMinutes,
            recurrenceWeeks,
            maxCapacity: resolvedCapacity,
            deliveryMode,
            meetingUrl: deliveryMode === "online" ? meetingUrl : null,
          })
        : await createSessionAction({
            schoolSlug,
            hallId: deliveryMode === "online" ? null : selectedHallId,
            subjectId,
            titleAr: resolvedTitle,
            startsAtIso,
            durationMinutes,
            maxCapacity: resolvedCapacity,
            deliveryMode,
            meetingUrl: deliveryMode === "online" ? meetingUrl : null,
          });

      if (!result.ok) {
        if (result.error.code === "SCHEDULE_CONFLICT") {
          setConflictHint({
            message: result.error.message,
            nextFreeSlotIso:
              (result.error.details?.nextFreeSlotIso as string | null) ?? null,
            alternativeHallCode:
              (result.error.details?.alternativeHallCode as string | null) ?? null,
          });
        }
        toast({
          title: "تعذر إتمام الجدولة",
          description: result.error.message,
          variant: "error",
        });
        return;
      }

      if ("createdCount" in result.data) {
        toast({
          title: `تم جدولة ${formatArabicNumber(result.data.createdCount)} حصص أسبوعية ✓`,
          description:
            result.data.conflictDates.length > 0
              ? `تعارض في ${formatArabicNumber(result.data.conflictDates.length)} تواريخ تم تخطيها`
              : "أصبحت كافة الحصص متاحة لحجز الطلاب.",
          variant: "success",
        });
      } else {
        toast({
          title: "تم تثبيت الموعد بنجاح ✓",
          description:
            deliveryMode === "online"
              ? "حصة البث المباشر متاحة للطلاب الآن."
              : "تم حجز القاعة وإتاحة المقاعد للطلاب.",
          variant: "success",
        });
      }

      router.push(`/s/${schoolSlug}/teacher`);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleBook} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left 7 Cols: Flexible Date & Time Picker */}
      <div className="flex flex-col gap-5 lg:col-span-7">
        <MotionReveal>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="primary" size="md">
              نظام جدولة مرن بلا حد زمني
            </Badge>
            <Badge variant="info" size="md">
              حضوري + أونلاين سعة مفتوحة
            </Badge>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-[#0A1F44] dark:text-white">
            جدولة حصة جديدة أو سلسلة مواعيد
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            اختر أي تاريخ قادم بحرية، وحدد القاعة المدرسية أو فعّل البث الأونلاين المفتوح
          </p>
        </MotionReveal>

        {/* Delivery Mode Switch */}
        <Card className="p-2">
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[var(--bg-sunken)] p-1">
            <button
              type="button"
              onClick={() => setDeliveryMode("in_person")}
              className={cn(
                "flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-bold transition-all",
                deliveryMode === "in_person"
                  ? "bg-[var(--bg-surface)] text-[#0A1F44] shadow-sm dark:text-white"
                  : "text-[var(--text-muted)]"
              )}
            >
              <MapPin className="h-4 w-4 text-[#2563EB]" />
              <span>داخل قاعة بالمدرسة</span>
            </button>
            <button
              type="button"
              onClick={() => setDeliveryMode("online")}
              className={cn(
                "flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-bold transition-all",
                deliveryMode === "online"
                  ? "bg-[var(--bg-surface)] text-[#0A1F44] shadow-sm dark:text-cyan-300"
                  : "text-[var(--text-muted)]"
              )}
            >
              <Laptop className="h-4 w-4 text-cyan-500" />
              <span>بث مباشر أونلاين</span>
            </button>
          </div>
        </Card>

        {/* Hall Selector (In-Person only) */}
        {deliveryMode === "in_person" && (
          <Card className="p-4">
            <label className="mb-2 block text-xs font-bold text-[var(--text-muted)]">
              ١. اختر القاعة المدرسية
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {data.halls.map((hall) => {
                const active = hall.id === selectedHallId;
                return (
                  <button
                    key={hall.id}
                    type="button"
                    onClick={() => {
                      setSelectedHallId(hall.id);
                      setMaxCapacity((prev) => Math.min(Math.max(10, prev), hall.maxCapacity));
                    }}
                    className={cn(
                      "flex cursor-pointer items-center justify-between rounded-2xl border p-3.5 text-right transition-all",
                      active
                        ? "border-[#2563EB] bg-[#EEF5FF] dark:border-blue-400 dark:bg-blue-500/15"
                        : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] hover:border-[#2563EB]/40"
                    )}
                  >
                    <div>
                      <p className="text-sm font-bold text-[var(--text-primary)]">
                        {hall.nameAr}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] tabular-nums">
                        كود {hall.code} · {formatArabicNumber(hall.maxCapacity)} مقعد
                      </p>
                    </div>
                    {active && <CheckCircle2 className="h-5 w-5 text-[#2563EB]" />}
                  </button>
                );
              })}
            </div>
          </Card>
        )}

        {/* Unlimited Future Date Picker + Quick Jump */}
        <Card className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)]">
              <CalendarDays className="h-4 w-4 text-[#2563EB]" />
              <span>٢. اختر التاريخ (أي يوم قادم — بعد أسبوع، شهر، أو أكثر)</span>
            </label>
            <input
              type="date"
              min={todayKey}
              value={selectedDayKey}
              onChange={(e) => {
                if (e.target.value) setSelectedDayKey(e.target.value);
              }}
              dir="ltr"
              className="min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm font-bold text-[var(--text-primary)]"
            />
          </div>

          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {quickDays.map((day) => {
              const active = day.dateKey === selectedDayKey;
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onClick={() => setSelectedDayKey(day.dateKey)}
                  className={cn(
                    "min-w-[80px] shrink-0 cursor-pointer rounded-2xl border px-3 py-2 text-center transition-all",
                    active
                      ? "border-[#2563EB] bg-[#2563EB] text-white"
                      : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-primary)] hover:border-[#2563EB]/40"
                  )}
                >
                  <p className="text-[11px] font-bold opacity-85">{day.weekday}</p>
                  <p className="text-xs font-extrabold tabular-nums">{day.label}</p>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Time Slots Matrix + Custom Time Input */}
        <Card className="p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)]">
              <Clock className="h-4 w-4 text-[#2563EB]" />
              <span>٣. التوقيت (اختر فترة أو حدد ساعة مخصصة)</span>
            </span>
            <input
              type="time"
              value={selectedTime}
              onChange={(e) => {
                if (e.target.value) setSelectedTime(e.target.value);
              }}
              dir="ltr"
              className="min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm font-bold tabular-nums text-[var(--text-primary)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {SLOT_PRESET_TIMES.map((timeStr) => {
              const slotStatus = checkSlotStatus(timeStr);
              const isSelected = selectedTime === timeStr;
              const hourNum = Number(timeStr.split(":")[0]);
              const label12 =
                hourNum === 12
                  ? "١٢:٠٠ م"
                  : hourNum > 12
                    ? `${formatArabicNumber(hourNum - 12)}:٠٠ م`
                    : `${formatArabicNumber(hourNum)}:٠٠ ص`;

              return (
                <button
                  key={timeStr}
                  type="button"
                  disabled={slotStatus.occupied}
                  onClick={() => {
                    setSelectedTime(timeStr);
                    setConflictHint(null);
                  }}
                  className={cn(
                    "min-h-[64px] rounded-2xl border p-2.5 text-right transition-all",
                    slotStatus.occupied
                      ? "slot-locked-hatch cursor-not-allowed border-[var(--border-hairline)] opacity-65"
                      : isSelected
                        ? "cursor-pointer border-[#2563EB] bg-[#EEF5FF] ring-2 ring-[#2563EB]/25 dark:border-blue-400 dark:bg-blue-500/20"
                        : "cursor-pointer border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[#2563EB]/50"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold tabular-nums text-[var(--text-primary)]">
                      {label12}
                    </span>
                    {slotStatus.occupied ? (
                      <Lock className="h-3.5 w-3.5 text-red-500" />
                    ) : isSelected ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#2563EB]" />
                    ) : null}
                  </div>
                  <p className="mt-1 truncate text-[10px] font-semibold text-[var(--text-muted)]">
                    {slotStatus.occupied ? slotStatus.reason : "متاح للحجز"}
                  </p>
                </button>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Right 5 Cols: Details & Submit */}
      <div className="lg:col-span-5">
        <Card className="sticky top-24">
          <CardHeader className="border-b border-[var(--border-hairline)]">
            <CardTitle className="text-lg">تفاصيل الحصة وسعة الحضور</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 pt-5">
            {conflictHint && (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs font-semibold text-red-900 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-200">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{conflictHint.message}</span>
                </div>
              </div>
            )}

            <SelectInput
              label="المادة (الصف الثاني الثانوي — بكالوريا)"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
            >
              {data.subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.nameAr}
                </option>
              ))}
            </SelectInput>

            <Input
              label="عنوان المراجعة أو الحصة"
              placeholder="مثال: مراجعة الفصل الأول — الكهرباء"
              value={titleAr}
              onChange={(e) => setTitleAr(e.target.value)}
            />

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[var(--text-muted)]">
                مدة الحصة (بالدقائق)
              </label>
              <div className="grid grid-cols-4 gap-2">
                {DURATION_OPTIONS.map((dur) => (
                  <button
                    key={dur}
                    type="button"
                    onClick={() => setDurationMinutes(dur)}
                    className={cn(
                      "min-h-[42px] cursor-pointer rounded-xl border text-xs font-bold tabular-nums",
                      durationMinutes === dur
                        ? "border-[#2563EB] bg-[#2563EB] text-white"
                        : "border-[var(--border-hairline)] bg-[var(--bg-sunken)] text-[var(--text-primary)]"
                    )}
                  >
                    {formatArabicNumber(dur)} د
                  </button>
                ))}
              </div>
            </div>

            {deliveryMode === "online" ? (
              <div className="flex flex-col gap-3 rounded-2xl border border-cyan-500/25 bg-cyan-50/50 p-3.5 dark:bg-cyan-500/10">
                <Input
                  label="رابط البث المباشر (HTTPS — اختياري)"
                  dir="ltr"
                  type="url"
                  placeholder="https://meet.google.com/..."
                  value={meetingUrl}
                  onChange={(e) => setMeetingUrl(e.target.value)}
                />

                <button
                  type="button"
                  onClick={() => setUnlimitedOnline((prev) => !prev)}
                  className={cn(
                    "flex min-h-[44px] cursor-pointer items-center justify-between rounded-xl border px-3 text-xs font-bold transition-colors",
                    unlimitedOnline
                      ? "border-[#2563EB] bg-[#EEF5FF] text-[#0B63CE] dark:border-cyan-400 dark:bg-blue-500/20 dark:text-cyan-200"
                      : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                  )}
                >
                  <span className="inline-flex items-center gap-2">
                    <InfinityIcon className="h-4 w-4" />
                    <span>سعة مفتوحة لجميع الطلاب (بلا حد أقصى)</span>
                  </span>
                  <span>{unlimitedOnline ? "مفعل ✓" : "مخصص"}</span>
                </button>

                {!unlimitedOnline && (
                  <Input
                    label="الحد الأقصى للطلاب (عدد مخصص)"
                    type="number"
                    dir="ltr"
                    min={1}
                    max={100000}
                    value={maxCapacity}
                    onChange={(e) => setMaxCapacity(Number(e.target.value) || 50)}
                  />
                )}
              </div>
            ) : (
              <Input
                label={`سعة المقاعد المسموحة (حد القاعة ${formatArabicNumber(
                  selectedHall?.maxCapacity ?? 50
                )})`}
                type="number"
                dir="ltr"
                min={10}
                max={selectedHall?.maxCapacity ?? 500}
                value={maxCapacity}
                onChange={(e) => setMaxCapacity(Number(e.target.value) || 30)}
              />
            )}

            {/* Optional Weekly Recurrence */}
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-3.5">
              <button
                type="button"
                onClick={() => setIsWeeklySeries((prev) => !prev)}
                className="flex w-full cursor-pointer items-center justify-between text-xs font-bold text-[var(--text-primary)]"
              >
                <span className="inline-flex items-center gap-2">
                  <Repeat className="h-4 w-4 text-[#2563EB]" />
                  <span>تكرار الحصة أسبوعياً تلقائياً</span>
                </span>
                <Badge variant={isWeeklySeries ? "primary" : "neutral"} size="sm">
                  {isWeeklySeries ? "مفعل" : "مرة واحدة"}
                </Badge>
              </button>

              {isWeeklySeries && (
                <div className="mt-3">
                  <Input
                    label="عدد الأسابيع"
                    type="number"
                    dir="ltr"
                    min={1}
                    max={24}
                    value={recurrenceWeeks}
                    onChange={(e) =>
                      setRecurrenceWeeks(
                        Math.max(1, Math.min(24, Number(e.target.value) || 4))
                      )
                    }
                  />
                </div>
              )}
            </div>

            <Button
              type="submit"
              variant="emerald"
              size="lg"
              fullWidth
              loading={submitting}
              leftIcon={<Plus className="h-5 w-5" />}
            >
              {isWeeklySeries
                ? `جدولة ${formatArabicNumber(recurrenceWeeks)} حصص أسبوعية`
                : "تأكيد ونشر الحصة للطلاب"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
