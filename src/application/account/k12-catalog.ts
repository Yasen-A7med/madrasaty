import { createClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import { isBranchingGradeCode } from "@/domain/academic/k12-curriculum";
import type { EducationSystem, StageCode } from "@/domain/academic/schemas";
import type { Database } from "@/infrastructure/supabase/database.types";
import { getPublicEnv } from "@/lib/env";

export interface K12CatalogElectiveItem {
  readonly id: string;
  readonly code: string;
  readonly nameAr: string;
  readonly electiveGroupCode: string | null;
}

export interface K12CatalogTrackItem {
  readonly id: string;
  readonly code: string;
  readonly nameAr: string;
  readonly electives: readonly K12CatalogElectiveItem[];
}

export interface K12CatalogGradeItem {
  readonly id: string;
  readonly code: string;
  readonly nameAr: string;
  readonly stageCode: StageCode;
  readonly educationSystem: EducationSystem | null;
  readonly sortOrder: number;
  readonly hasBranchSelection: boolean;
  readonly tracks: readonly K12CatalogTrackItem[];
}

export interface K12SchoolCatalogItem {
  readonly id: string;
  readonly slug: string;
  readonly nameAr: string;
  readonly governorate: string;
  readonly grades: readonly K12CatalogGradeItem[];
}

const fetchK12RegistrationCatalogCached = unstable_cache(
  async (): Promise<readonly K12SchoolCatalogItem[]> => {
    const env = getPublicEnv();
    const supabase = createClient<Database>(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const [schoolsRes, gradesRes, tracksRes, tsRes] = await Promise.all([
      supabase
        .from("schools")
        .select("id, slug, name_ar, governorate")
        .eq("is_active", true)
        .order("created_at", { ascending: true }),
      supabase
        .from("academic_grades")
        .select("id, school_id, code, name_ar, stage_code, education_system, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("academic_tracks")
        .select("id, school_id, grade_id, code, name_ar, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("track_subjects")
        .select(
          "track_id, subject_id, elective_group_code, subjects!track_subjects_subject_id_fkey ( id, code, name_ar, subject_type, elective_group_code, is_active )"
        ),
    ]);

    const electivesByTrack = new Map<string, K12CatalogElectiveItem[]>();
    for (const row of tsRes.data ?? []) {
      const subj = row.subjects as unknown as {
        id: string;
        code: string;
        name_ar: string;
        subject_type: string;
        elective_group_code: string | null;
        is_active: boolean;
      } | null;
      if (!subj || !subj.is_active || subj.subject_type !== "track_elective") {
        continue;
      }
      const list = electivesByTrack.get(row.track_id) ?? [];
      list.push({
        id: subj.id,
        code: subj.code,
        nameAr: subj.name_ar,
        electiveGroupCode: subj.elective_group_code ?? row.elective_group_code ?? null,
      });
      electivesByTrack.set(row.track_id, list);
    }

    const tracksByGrade = new Map<string, K12CatalogTrackItem[]>();
    for (const tr of tracksRes.data ?? []) {
      const list = tracksByGrade.get(tr.grade_id) ?? [];
      list.push({
        id: tr.id,
        code: tr.code,
        nameAr: tr.name_ar,
        electives: electivesByTrack.get(tr.id) ?? [],
      });
      tracksByGrade.set(tr.grade_id, list);
    }

    const gradesBySchool = new Map<string, K12CatalogGradeItem[]>();
    for (const g of gradesRes.data ?? []) {
      const gradeTracks = tracksByGrade.get(g.id) ?? [];
      if (gradeTracks.length === 0) continue;
      const list = gradesBySchool.get(g.school_id) ?? [];
      list.push({
        id: g.id,
        code: g.code,
        nameAr: g.name_ar,
        stageCode: g.stage_code,
        educationSystem: g.education_system,
        sortOrder: g.sort_order,
        hasBranchSelection: isBranchingGradeCode(g.code) || gradeTracks.length > 1,
        tracks: gradeTracks,
      });
      gradesBySchool.set(g.school_id, list);
    }

    const results: K12SchoolCatalogItem[] = [];
    for (const school of schoolsRes.data ?? []) {
      const schoolGrades = gradesBySchool.get(school.id) ?? [];
      if (schoolGrades.length === 0) continue;

      results.push({
        id: school.id,
        slug: school.slug,
        nameAr: school.name_ar,
        governorate: school.governorate,
        grades: schoolGrades,
      });
    }

    return results;
  },
  ["k12-registration-catalog:v1"],
  {
    revalidate: 120,
    tags: ["catalog", "schools", "academic_grades", "academic_tracks", "subjects", "track_subjects"],
  }
);

/**
 * Loads all active K-12 Egyptian Public Arabic schools, stages, Secondary systems,
 * 15 grades, tracks/branches, and optional electives for registration & Account Settings.
 */
export async function listK12RegistrationCatalog(): Promise<readonly K12SchoolCatalogItem[]> {
  return fetchK12RegistrationCatalogCached();
}
