import { matchesArabicQuery } from "@/lib/arabic-search";

/** Single source of truth matching Postgres RPC `set_lecture_secret_password` (`>= 6` chars). */
export const SECRET_LECTURE_MIN_PASSWORD_LENGTH = 6;

export interface FilterableSubjectOption {
  readonly key: string;
  readonly nameAr: string;
  readonly trackCodes: readonly string[];
  readonly isCommonSubject: boolean;
}

export interface FilterableGlobalLecture {
  readonly titleAr: string;
  readonly schoolNameAr: string;
  readonly subjectKey: string;
  readonly subjectNameAr: string;
  readonly teacherCode: string;
  readonly trackCodes: readonly string[];
  readonly isCommonSubject: boolean;
}

/**
 * Returns subjects applicable to a selected Baccalaureate track:
 * includes both shared mandatory core subjects (`isCommonSubject`) and the track's own specialized electives.
 */
export function getSubjectsForSelectedTrack<T extends FilterableSubjectOption>(
  subjects: readonly T[],
  selectedTrack: string
): readonly T[] {
  if (selectedTrack === "all") {
    return [];
  }
  return subjects.filter(
    (s) => s.isCommonSubject || s.trackCodes.includes(selectedTrack)
  );
}

/**
 * Filters global recorded lectures by Baccalaureate track (preserving shared core subjects),
 * selected subject, and diacritic-tolerant Arabic/Latin search query.
 */
export function filterGlobalLectures<T extends FilterableGlobalLecture>(
  lectures: readonly T[],
  criteria: {
    readonly selectedTrack: string;
    readonly selectedSubject: string;
    readonly searchQuery: string;
  }
): readonly T[] {
  return lectures.filter((l) => {
    if (
      criteria.selectedTrack !== "all" &&
      !l.isCommonSubject &&
      !l.trackCodes.includes(criteria.selectedTrack)
    ) {
      return false;
    }
    if (criteria.selectedSubject !== "all" && l.subjectKey !== criteria.selectedSubject) {
      return false;
    }
    if (criteria.searchQuery.trim()) {
      return (
        matchesArabicQuery(l.titleAr, criteria.searchQuery) ||
        matchesArabicQuery(l.schoolNameAr, criteria.searchQuery) ||
        matchesArabicQuery(l.subjectNameAr, criteria.searchQuery) ||
        matchesArabicQuery(l.teacherCode, criteria.searchQuery)
      );
    }
    return true;
  });
}
