import { z } from "zod";
import type { UserRole } from "@/infrastructure/supabase/database.types";

/**
 * Only active student accounts may self-convert into teacher accounts.
 * Admin, super-admin, and already-teacher accounts are explicitly excluded.
 */
export function canConvertAccountToTeacher(role: UserRole): boolean {
  return role === "student";
}

export const convertToTeacherSchema = z.object({
  specialtyAr: z
    .string()
    .trim()
    .max(120, "التخصص الدراسي يجب ألا يتجاوز ١٢٠ حرفاً")
    .optional()
    .nullable(),
  qualificationsAr: z
    .string()
    .trim()
    .max(240, "المؤهل العلمي يجب ألا يتجاوز ٢٤٠ حرفاً")
    .optional()
    .nullable(),
  experienceYears: z.coerce
    .number()
    .int("سنوات الخبرة يجب أن تكون رقماً صحيحاً")
    .min(0, "سنوات الخبرة لا يمكن أن تكون سالبة")
    .max(50, "سنوات الخبرة يجب ألا تتجاوز ٥٠ عاماً")
    .optional(),
});

export type ConvertToTeacherInput = z.input<typeof convertToTeacherSchema>;
