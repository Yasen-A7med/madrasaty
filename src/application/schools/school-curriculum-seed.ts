import { revalidateTag } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/infrastructure/supabase/database.types";

/**
 * Provisions the full 2026/2027 Egyptian Public Arabic K-12 curriculum (15 grades,
 * 24 tracks, graded/non-graded subjects, and starter lecture halls) for a newly created school.
 */
export async function provisionSchoolK12CurriculumAndHalls(
  supabase: SupabaseClient<Database>,
  schoolId: string
): Promise<void> {
  const { error: seedErr } = await supabase.rpc("seed_school_k12_curriculum", {
    p_school_id: schoolId,
  });

  if (seedErr) {
    throw new Error(`Failed to seed school K-12 curriculum: ${seedErr.message}`);
  }

  await supabase.from("halls").insert([
    {
      school_id: schoolId,
      code: "HALL-1",
      name_ar: "قاعة ١",
      building_ar: "المبنى الرئيسي",
      floor_label_ar: "الدور الأول",
      max_capacity: 60,
      status: "active",
    },
    {
      school_id: schoolId,
      code: "HALL-2",
      name_ar: "قاعة ٢",
      building_ar: "المبنى الرئيسي",
      floor_label_ar: "الدور الثاني",
      max_capacity: 45,
      status: "active",
    },
  ]);

  revalidateTag("catalog", "max");
  revalidateTag("academic_grades", "max");
  revalidateTag("academic_tracks", "max");
  revalidateTag("subjects", "max");
  revalidateTag("track_subjects", "max");
}
