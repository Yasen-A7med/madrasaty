import type { HallStatus } from "@/infrastructure/supabase/database.types";

export type StageKey = "primary" | "preparatory" | "secondary";
export type EducationSystemKey = "general" | "baccalaureate";

export type TrackKey =
  | "GENERAL"
  | "SCI"
  | "LIT"
  | "SCI_BIO"
  | "SCI_MATH"
  | "ENG_TRACK"
  | "MED_TRACK"
  | "BUS_TRACK"
  | "ART_TRACK"
  | "ENGINEERING"
  | "MEDICINE_LIFE"
  | "BUSINESS"
  | "ARTS_HUMANITIES";

export interface TrackStyleConfig {
  readonly code: TrackKey;
  readonly iconKey: "cpu" | "microscope" | "briefcase" | "book-open" | "graduation-cap" | "flask";
  readonly hex: string;
  readonly badgeClass: string;
  readonly iconBoxClass: string;
  readonly activeBorderClass: string;
  readonly shortLabelAr: string;
}

const GENERAL_STYLE: TrackStyleConfig = {
  code: "GENERAL",
  iconKey: "graduation-cap",
  hex: "#012B65",
  badgeClass:
    "border-[#012B65]/20 bg-[#E9F1FD] text-[#011738] dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-200",
  iconBoxClass:
    "border-[#012B65]/20 bg-[#E9F1FD] text-[#012B65] dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-300",
  activeBorderClass:
    "border-[#012B65] ring-2 ring-[#012B65]/15 dark:border-blue-400 dark:ring-blue-400/25",
  shortLabelAr: "المسار العام",
};

const SCI_STYLE: TrackStyleConfig = {
  code: "SCI",
  iconKey: "flask",
  hex: "#023577",
  badgeClass:
    "border-[#023577]/25 bg-[#E9F1FD] text-[#012B65] dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-200",
  iconBoxClass:
    "border-[#023577]/25 bg-[#E9F1FD] text-[#023577] dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-300",
  activeBorderClass:
    "border-[#023577] ring-2 ring-[#023577]/20 dark:border-sky-400 dark:ring-sky-400/25",
  shortLabelAr: "الشعبة العلمية",
};

const SCI_BIO_STYLE: TrackStyleConfig = {
  code: "SCI_BIO",
  iconKey: "microscope",
  hex: "#15803D",
  badgeClass:
    "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200",
  iconBoxClass:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300",
  activeBorderClass:
    "border-emerald-600 ring-2 ring-emerald-600/15 dark:border-emerald-400 dark:ring-emerald-400/25",
  shortLabelAr: "علمي علوم",
};

const SCI_MATH_STYLE: TrackStyleConfig = {
  code: "SCI_MATH",
  iconKey: "cpu",
  hex: "#012B65",
  badgeClass:
    "border-[#012B65]/25 bg-[#E9F1FD] text-[#011738] dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-200",
  iconBoxClass:
    "border-[#012B65]/25 bg-[#E9F1FD] text-[#012B65] dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-300",
  activeBorderClass:
    "border-[#012B65] ring-2 ring-[#012B65]/20 dark:border-blue-400 dark:ring-blue-400/25",
  shortLabelAr: "علمي رياضة",
};

const LIT_STYLE: TrackStyleConfig = {
  code: "LIT",
  iconKey: "book-open",
  hex: "#8F5B04",
  badgeClass:
    "border-[#C98718]/35 bg-amber-50 text-[#7A4B02] dark:border-[#E6A82A]/35 dark:bg-[#E6A82A]/15 dark:text-[#F8C647]",
  iconBoxClass:
    "border-[#C98718]/35 bg-amber-50 text-[#8F5B04] dark:border-[#E6A82A]/35 dark:bg-[#E6A82A]/15 dark:text-[#F8C647]",
  activeBorderClass:
    "border-[#C98718] ring-2 ring-[#C98718]/20 dark:border-[#F8C647] dark:ring-[#F8C647]/25",
  shortLabelAr: "الشعبة الأدبية",
};

const ENG_STYLE: TrackStyleConfig = {
  code: "ENG_TRACK",
  iconKey: "cpu",
  hex: "#012B65",
  badgeClass:
    "border-[#012B65]/25 bg-[#E9F1FD] text-[#011738] dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-200",
  iconBoxClass:
    "border-[#012B65]/25 bg-[#E9F1FD] text-[#012B65] dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-300",
  activeBorderClass:
    "border-[#012B65] ring-2 ring-[#012B65]/20 dark:border-blue-400 dark:ring-blue-400/25",
  shortLabelAr: "الهندسة وعلوم الحاسب",
};

const MED_STYLE: TrackStyleConfig = {
  code: "MED_TRACK",
  iconKey: "microscope",
  hex: "#15803D",
  badgeClass:
    "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200",
  iconBoxClass:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300",
  activeBorderClass:
    "border-emerald-600 ring-2 ring-emerald-600/15 dark:border-emerald-400 dark:ring-emerald-400/25",
  shortLabelAr: "طب وعلوم الحياة",
};

const BUS_STYLE: TrackStyleConfig = {
  code: "BUS_TRACK",
  iconKey: "briefcase",
  hex: "#C98718",
  badgeClass:
    "border-[#C98718]/35 bg-amber-50 text-[#7A4B02] dark:border-[#E6A82A]/35 dark:bg-[#E6A82A]/15 dark:text-[#F8C647]",
  iconBoxClass:
    "border-[#C98718]/35 bg-amber-50 text-[#8F5B04] dark:border-[#E6A82A]/35 dark:bg-[#E6A82A]/15 dark:text-[#F8C647]",
  activeBorderClass:
    "border-[#C98718] ring-2 ring-[#C98718]/20 dark:border-[#F8C647] dark:ring-[#F8C647]/25",
  shortLabelAr: "الأعمال",
};

const ART_STYLE: TrackStyleConfig = {
  code: "ART_TRACK",
  iconKey: "book-open",
  hex: "#023577",
  badgeClass:
    "border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-200",
  iconBoxClass:
    "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-300",
  activeBorderClass:
    "border-sky-700 ring-2 ring-sky-700/15 dark:border-sky-400 dark:ring-sky-400/25",
  shortLabelAr: "الآداب والفنون",
};

const TRACK_STYLE_MAP: Readonly<Record<TrackKey, TrackStyleConfig>> = {
  GENERAL: GENERAL_STYLE,
  SCI: SCI_STYLE,
  LIT: LIT_STYLE,
  SCI_BIO: SCI_BIO_STYLE,
  SCI_MATH: SCI_MATH_STYLE,
  ENG_TRACK: ENG_STYLE,
  ENGINEERING: ENG_STYLE,
  MED_TRACK: MED_STYLE,
  MEDICINE_LIFE: MED_STYLE,
  BUS_TRACK: BUS_STYLE,
  BUSINESS: BUS_STYLE,
  ART_TRACK: ART_STYLE,
  ARTS_HUMANITIES: ART_STYLE,
};

export function getTrackStyle(codeOrIcon?: string | null): TrackStyleConfig {
  if (!codeOrIcon) {
    return GENERAL_STYLE;
  }
  const normalized = codeOrIcon.trim().toUpperCase();
  if (normalized in TRACK_STYLE_MAP) {
    return TRACK_STYLE_MAP[normalized as TrackKey];
  }
  switch (codeOrIcon.trim().toLowerCase()) {
    case "microscope":
      return MED_STYLE;
    case "briefcase":
      return BUS_STYLE;
    case "book-open":
      return ART_STYLE;
    case "flask":
      return SCI_STYLE;
    default:
      return ENG_STYLE;
  }
}

export interface StageStyleConfig {
  readonly code: StageKey;
  readonly labelAr: string;
  readonly badgeClass: string;
}

const STAGE_STYLE_MAP: Readonly<Record<StageKey, StageStyleConfig>> = {
  primary: {
    code: "primary",
    labelAr: "المرحلة الابتدائية",
    badgeClass:
      "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-200",
  },
  preparatory: {
    code: "preparatory",
    labelAr: "المرحلة الإعدادية",
    badgeClass:
      "border-[#012B65]/25 bg-[#E9F1FD] text-[#011738] dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-200",
  },
  secondary: {
    code: "secondary",
    labelAr: "المرحلة الثانوية",
    badgeClass:
      "border-[#C98718]/40 bg-amber-50 text-[#7A4B02] dark:border-[#E6A82A]/35 dark:bg-[#E6A82A]/15 dark:text-[#F8C647]",
  },
};

export function getStageStyle(stageCode?: string | null): StageStyleConfig {
  if (stageCode === "primary" || stageCode === "preparatory" || stageCode === "secondary") {
    return STAGE_STYLE_MAP[stageCode];
  }
  return STAGE_STYLE_MAP.secondary;
}

export interface SystemStyleConfig {
  readonly code: EducationSystemKey;
  readonly labelAr: string;
  readonly badgeClass: string;
}

const SYSTEM_STYLE_MAP: Readonly<Record<EducationSystemKey, SystemStyleConfig>> = {
  general: {
    code: "general",
    labelAr: "الثانوية العامة (النظام الحديث)",
    badgeClass:
      "border-[#012B65]/25 bg-[#E9F1FD] text-[#011738] dark:border-blue-400/35 dark:bg-blue-500/15 dark:text-blue-200",
  },
  baccalaureate: {
    code: "baccalaureate",
    labelAr: "نظام البكالوريا المصرية",
    badgeClass:
      "border-[#C98718]/40 bg-amber-50 text-[#7A4B02] dark:border-[#E6A82A]/35 dark:bg-[#E6A82A]/15 dark:text-[#F8C647]",
  },
};

export function getSystemStyle(system?: string | null): SystemStyleConfig | null {
  if (system === "general" || system === "baccalaureate") {
    return SYSTEM_STYLE_MAP[system];
  }
  return null;
}

export type BadgeTone = "neutral" | "primary" | "gold" | "success" | "warning" | "danger" | "info" | "mono";

export const HALL_STATUS_TONES: Readonly<Record<HallStatus, BadgeTone>> = {
  active: "success",
  maintenance: "warning",
  archived: "neutral",
};
