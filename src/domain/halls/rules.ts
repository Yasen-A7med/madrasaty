import type {
  BookingStatus,
  DeliveryMode,
  HallStatus,
  SessionStatus,
  UserRole,
} from "@/infrastructure/supabase/database.types";

/** Matches PostgreSQL `halls_max_capacity_chk` (`CHECK (max_capacity BETWEEN 10 AND 500)`). */
export const HALL_CAPACITY_MIN = 10;
export const HALL_CAPACITY_MAX = 500;

export interface HallSessionDeactivationCandidate {
  readonly status: SessionStatus;
  readonly endsAt: string;
}

/**
 * Returns true if a session blocks moving its physical hall into `maintenance` or `archived`.
 * Covers scheduled, full, and currently ongoing sessions whose end time is still in the future.
 */
export function isBlockingSessionForHallDeactivation(
  session: HallSessionDeactivationCandidate,
  nowMs: number = Date.now()
): boolean {
  if (session.status !== "scheduled" && session.status !== "full" && session.status !== "ongoing") {
    return false;
  }
  const endMs = new Date(session.endsAt).getTime();
  return Number.isFinite(endMs) && endMs > nowMs;
}

export interface ReallocationSessionSubject {
  readonly status: SessionStatus;
  readonly deliveryMode: DeliveryMode;
  readonly maxCapacity: number | null;
  readonly bookedSeatsCount: number;
}

export interface ReallocationTargetHall {
  readonly status: HallStatus;
  readonly maxCapacity: number;
}

export type HallReallocationDecision =
  | {
      readonly ok: true;
      readonly nextMaxCapacity: number;
      readonly nextStatus: SessionStatus;
    }
  | {
      readonly ok: false;
      readonly code: "CONFLICT" | "NOT_FOUND" | "VALIDATION_ERROR";
      readonly messageAr: string;
    };

/**
 * Pure domain invariant checker for reallocating a session to another physical hall:
 * - Rejects cancelled/completed sessions
 * - Rejects online sessions (`deliveryMode === 'online'`)
 * - Rejects inactive/maintenance target halls
 * - Rejects target halls smaller than `bookedSeatsCount`
 * - Clamps `maxCapacity` to `targetHall.maxCapacity` and updates `full`/`scheduled` status
 */
export function validateHallReallocation(
  session: ReallocationSessionSubject,
  targetHall: ReallocationTargetHall
): HallReallocationDecision {
  if (session.status === "cancelled" || session.status === "completed") {
    return {
      ok: false,
      code: "CONFLICT",
      messageAr: "لا يمكن نقل قاعة لحصة ملغاة أو منتهية.",
    };
  }

  if (session.deliveryMode === "online") {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      messageAr: "الحصة أونلاين ولا ترتبط بقاعة فعلية لإعادة تخصيصها.",
    };
  }

  if (targetHall.status !== "active") {
    return {
      ok: false,
      code: "NOT_FOUND",
      messageAr: "القاعة البديلة غير مفعلة حالياً.",
    };
  }

  if (session.bookedSeatsCount > targetHall.maxCapacity) {
    return {
      ok: false,
      code: "CONFLICT",
      messageAr: `سعة القاعة البديلة (${targetHall.maxCapacity}) أقل من عدد الطلاب المسجلين حالياً (${session.bookedSeatsCount}).`,
    };
  }

  const nextMaxCapacity =
    session.maxCapacity === null
      ? targetHall.maxCapacity
      : Math.min(session.maxCapacity, targetHall.maxCapacity);

  let nextStatus: SessionStatus = session.status;
  if (session.status === "scheduled" && session.bookedSeatsCount >= nextMaxCapacity) {
    nextStatus = "full";
  } else if (session.status === "full" && session.bookedSeatsCount < nextMaxCapacity) {
    nextStatus = "scheduled";
  }

  return {
    ok: true,
    nextMaxCapacity,
    nextStatus,
  };
}

export interface MeetingLinkAccessContext {
  readonly viewerUserId: string | null;
  readonly viewerRole: UserRole | null;
  readonly viewerSchoolId: string | null;
  readonly viewerIsSuperAdmin: boolean;
  readonly sessionSchoolId: string;
  readonly sessionTeacherId: string;
  readonly viewerBookingStatus: BookingStatus | null;
}

/**
 * Pure domain mirror of `public.session_meeting_links` RLS (`SEC-12`):
 * strictly permits only super_admin, same-school school_admin, the session's assigned teacher,
 * or a student holding a `confirmed` or `checked_in` booking for that exact session.
 */
export function canAccessSessionMeetingLink(ctx: MeetingLinkAccessContext): boolean {
  if (!ctx.viewerUserId) {
    return false;
  }
  if (ctx.viewerIsSuperAdmin) {
    return true;
  }
  if (ctx.viewerRole === "school_admin" && ctx.viewerSchoolId === ctx.sessionSchoolId) {
    return true;
  }
  if (ctx.viewerUserId === ctx.sessionTeacherId) {
    return true;
  }
  return (
    ctx.viewerBookingStatus === "confirmed" ||
    ctx.viewerBookingStatus === "checked_in"
  );
}
