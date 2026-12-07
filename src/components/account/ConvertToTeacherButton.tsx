"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Briefcase } from "lucide-react";
import { convertStudentToTeacherAction } from "@/application/account/convert-to-teacher";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";

/**
 * Small, unobtrusive self-service control in Account Settings allowing a user
 * who accidentally registered as a student to switch their account to a teacher.
 */
export function ConvertToTeacherButton() {
  const router = useRouter();
  const { toast } = useToast();

  const [open, setOpen] = React.useState(false);
  const [specialtyAr, setSpecialtyAr] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleConfirm = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await convertStudentToTeacherAction({
        specialtyAr: specialtyAr.trim() || null,
      });

      if (!res.ok) {
        setError(res.error.message);
        return;
      }

      setOpen(false);
      toast({
        title: "تم تحويل حسابك إلى معلم بنجاح ✓",
        description:
          "يمكنك الآن التقديم للانضمام إلى مدرستك وإكمال بياناتك من بوابة المعلم.",
        variant: "success",
      });
      router.push(res.data.redirectTo);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)]/70 px-4 py-3">
        <span className="text-xs font-medium text-[var(--text-muted)]">
          سجّلت كطالب بالخطأ وأنت معلم؟
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
          leftIcon={<Briefcase className="h-3.5 w-3.5" />}
        >
          تحويل الحساب إلى معلم
        </Button>
      </div>

      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!submitting) {
            setOpen(nextOpen);
            if (!nextOpen) setError(null);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>تحويل الحساب إلى حساب معلم</DialogTitle>
            <DialogDescription>
              سيتم تحويل نوع حسابك من طالب إلى معلم، وإلغاء أي حجوزات طلابية قادمة، ثم نقلك
              مباشرةً إلى بوابة المعلم لتقديم طلب الانضمام إلى مدرستك.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirm} className="mt-4 flex flex-col gap-4">
            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 text-xs font-semibold text-red-800 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <Input
              label="التخصص الدراسي (اختياري)"
              placeholder="مثال: لغة عربية، رياضيات، فيزياء..."
              value={specialtyAr}
              onChange={(e) => setSpecialtyAr(e.target.value)}
              disabled={submitting}
            />

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => setOpen(false)}
                disabled={submitting}
              >
                إلغاء
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={submitting}
                leftIcon={<Briefcase className="h-4 w-4" />}
              >
                تأكيد التحويل إلى معلم
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
