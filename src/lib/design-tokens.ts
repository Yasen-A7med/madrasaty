import type { HallStatus } from "@/infrastructure/supabase/database.types";

export type TrackKey =
  | "ENG_TRACK"
  | "MED_TRACK"
  | "BUS_TRACK"
  | "ART_TRACK"
  | "ENGINEERING"
  | "MEDICINE_LIFE"
  | "BUSINESS"
  | "ARTS_HUMANITIES";

export interface TrackStyleConfig {
  readonly code: "ENG_TRACK" | "MED_TRACK" | "BUS_TRACK" | "ART_TRACK";
  readonly iconKey: "cpu" | "microscope" | "briefcase" | "book-open";
  readonly hex: string;
  readonly badgeClass: string;
  readonly iconBoxClass: string;
  readonly activeBorderClass: string;
  readonly shortLabelAr: string;
}

const ENG_STYLE: TrackStyleConfig = {
  code: "ENG_TRACK",
  iconKey: "cpu",
  hex: "#0B63CE",
  badgeClass:
    "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-200",
  iconBoxClass:
    "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300",
  activeBorderClass:
    "border-[#0B63CE] ring-2 ring-[#0B63CE]/15 dark:border-blue-400 dark:ring-blue-400/25",
  shortLabelAr: "الهندسة وعلوم الحاسب",
};

const MED_STYLE: TrackStyleConfig = {
  code: "MED_TRACK",
  iconKey: "microscope",
  hex: "#16A34A",
  badgeClass:
    "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200",
  iconBoxClass:
    "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300",
  activeBorderClass:
    "border-emerald-600 ring-2 ring-emerald-600/15 dark:border-emerald-400 dark:ring-emerald-400/25",
  shortLabelAr: "طب وعلوم الحياة",
};

const BUS_STYLE: TrackStyleConfig = {
  code: "BUS_TRACK",
  iconKey: "briefcase",
  hex: "#D97706",
  badgeClass:
    "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200",
  iconBoxClass:
    "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300",
  activeBorderClass:
    "border-amber-600 ring-2 ring-amber-600/15 dark:border-amber-400 dark:ring-amber-400/25",
  shortLabelAr: "الأعمال",
};

const ART_STYLE: TrackStyleConfig = {
  code: "ART_TRACK",
  iconKey: "book-open",
  hex: "#0284C7",
  badgeClass:
    "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-200",
  iconBoxClass:
    "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300",
  activeBorderClass:
    "border-sky-600 ring-2 ring-sky-600/15 dark:border-sky-400 dark:ring-sky-400/25",
  shortLabelAr: "الآداب والفنون",
};

const TRACK_STYLE_MAP: Readonly<Record<TrackKey, TrackStyleConfig>> = {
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
    return ENG_STYLE;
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
    default:
      return ENG_STYLE;
  }
}

export type BadgeTone = "neutral" | "primary" | "success" | "warning" | "danger" | "info" | "mono";

export const HALL_STATUS_TONES: Readonly<Record<HallStatus, BadgeTone>> = {
  active: "success",
  maintenance: "warning",
  archived: "neutral",
};
