import { DomainError } from "@/domain/common/errors";

export interface TimeInterval {
  readonly startsAt: Date | string;
  readonly endsAt: Date | string;
}

export interface BufferedSessionInterval extends TimeInterval {
  readonly id?: string;
  readonly bufferMinutes?: number;
}

export interface OccupiedRange {
  readonly startMs: number;
  readonly endMs: number;
  readonly bufferedEndMs: number;
  readonly startsAtIso: string;
  readonly endsAtIso: string;
  readonly bufferedEndsAtIso: string;
}

const MS_PER_MINUTE = 60_000;

export function toEpochMs(value: Date | string): number {
  const date = value instanceof Date ? value : new Date(value);
  const ms = date.getTime();
  if (Number.isNaN(ms)) {
    throw new DomainError("VALIDATION_ERROR", "Invalid timestamp provided for time slot");
  }
  return ms;
}

export function validateTimeInterval(interval: TimeInterval): {
  readonly startMs: number;
  readonly endMs: number;
} {
  const startMs = toEpochMs(interval.startsAt);
  const endMs = toEpochMs(interval.endsAt);

  if (startMs >= endMs) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Time interval end must be strictly after start"
    );
  }

  return { startMs, endMs };
}

/**
 * Computes half-open occupied range `[startsAt, endsAt + bufferMinutes)` matching
 * PostgreSQL `tstzrange(starts_at, ends_at + make_interval(mins => buffer_minutes), '[)')`.
 */
export function computeOccupiedRange(
  interval: TimeInterval,
  bufferMinutes = 0
): OccupiedRange {
  if (!Number.isFinite(bufferMinutes) || bufferMinutes < 0) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Buffer minutes must be a finite non-negative number"
    );
  }

  const { startMs, endMs } = validateTimeInterval(interval);
  const bufferedEndMs = endMs + bufferMinutes * MS_PER_MINUTE;

  return {
    startMs,
    endMs,
    bufferedEndMs,
    startsAtIso: new Date(startMs).toISOString(),
    endsAtIso: new Date(endMs).toISOString(),
    bufferedEndsAtIso: new Date(bufferedEndMs).toISOString(),
  };
}

/** Half-open `[start, end)` interval overlap predicate. Touching boundaries do not overlap. */
export function doHalfOpenIntervalsOverlap(
  aStartMs: number,
  aEndMs: number,
  bStartMs: number,
  bEndMs: number
): boolean {
  return aStartMs < bEndMs && bStartMs < aEndMs;
}

/**
 * Checks whether two hall or teacher sessions overlap when accounting for each
 * session's turnover buffer `[startsAt, endsAt + bufferMinutes)`.
 */
export function doBufferedSessionsOverlap(
  a: BufferedSessionInterval,
  b: BufferedSessionInterval,
  defaultBufferMinutes = 0
): boolean {
  const aBuffer = a.bufferMinutes ?? defaultBufferMinutes;
  const bBuffer = b.bufferMinutes ?? defaultBufferMinutes;

  const rangeA = computeOccupiedRange(a, aBuffer);
  const rangeB = computeOccupiedRange(b, bBuffer);

  return doHalfOpenIntervalsOverlap(
    rangeA.startMs,
    rangeA.bufferedEndMs,
    rangeB.startMs,
    rangeB.bufferedEndMs
  );
}

/**
 * Checks whether two student bookings overlap in wall-clock session time
 * (optionally enforcing a transition buffer between back-to-back sessions).
 */
export function doStudentSessionsOverlap(
  a: TimeInterval,
  b: TimeInterval,
  transitionBufferMinutes = 0
): boolean {
  return doBufferedSessionsOverlap(
    { ...a, bufferMinutes: transitionBufferMinutes },
    { ...b, bufferMinutes: transitionBufferMinutes }
  );
}

/** Filters existing sessions that conflict with a candidate session slot. */
export function findOverlappingSessions<T extends BufferedSessionInterval>(
  candidate: BufferedSessionInterval,
  existing: readonly T[],
  defaultBufferMinutes = 0
): readonly T[] {
  return existing.filter((other) => {
    if (candidate.id !== undefined && other.id !== undefined && candidate.id === other.id) {
      return false;
    }
    return doBufferedSessionsOverlap(candidate, other, defaultBufferMinutes);
  });
}

export function computeDurationMinutes(interval: TimeInterval): number {
  const { startMs, endMs } = validateTimeInterval(interval);
  return Math.round((endMs - startMs) / MS_PER_MINUTE);
}

const CAIRO_TZ = "Africa/Cairo";
const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

interface WallClockParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
  readonly dayOfWeek: number;
}

function getCairoWallClockParts(epochMs: number): WallClockParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: CAIRO_TZ,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(new Date(epochMs));
  const byType = new Map(parts.map((p) => [p.type, p.value]));
  const hourRaw = Number(byType.get("hour") ?? 0);
  return {
    year: Number(byType.get("year") ?? 2026),
    month: Number(byType.get("month") ?? 1),
    day: Number(byType.get("day") ?? 1),
    hour: hourRaw === 24 ? 0 : hourRaw,
    minute: Number(byType.get("minute") ?? 0),
    second: Number(byType.get("second") ?? 0),
    dayOfWeek: WEEKDAY_INDEX[byType.get("weekday") ?? "Sun"] ?? 0,
  };
}

function cairoWallClockToEpochMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number
): number {
  const targetAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  let guessMs = targetAsUtcMs;
  for (let i = 0; i < 3; i++) {
    const actual = getCairoWallClockParts(guessMs);
    const actualAsUtcMs = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second
    );
    const diffMs = targetAsUtcMs - actualAsUtcMs;
    if (diffMs === 0) {
      break;
    }
    guessMs += diffMs;
  }
  return guessMs;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export interface CairoRecurringSchedule {
  readonly dayOfWeek: number;
  readonly startTime: string;
  readonly startsOn: string;
  readonly endsOn: string;
  readonly occurrences: readonly {
    readonly startsAtIso: string;
    readonly endsAtIso: string;
    readonly cairoDate: string;
  }[];
}

/**
 * Generates weekly recurring session timestamps preserving the exact `Africa/Cairo` wall-clock
 * hour and minute across Egypt Daylight Saving Time transitions, with accurate Cairo `dayOfWeek`,
 * `startsOn`, and `endsOn` (date of the actual final occurrence).
 */
export function computeCairoRecurringSchedule(
  startsAtIso: string,
  durationMinutes: number,
  recurrenceWeeks: number
): CairoRecurringSchedule {
  const baseMs = toEpochMs(startsAtIso);
  if (!Number.isInteger(durationMinutes) || durationMinutes <= 0) {
    throw new DomainError("VALIDATION_ERROR", "Duration minutes must be a positive integer");
  }
  if (!Number.isInteger(recurrenceWeeks) || recurrenceWeeks < 1) {
    throw new DomainError("VALIDATION_ERROR", "Recurrence weeks must be at least 1");
  }

  const base = getCairoWallClockParts(baseMs);
  const occurrences: { startsAtIso: string; endsAtIso: string; cairoDate: string }[] = [];

  for (let week = 0; week < recurrenceWeeks; week++) {
    const shiftedDate = new Date(Date.UTC(base.year, base.month - 1, base.day + week * 7));
    const y = shiftedDate.getUTCFullYear();
    const m = shiftedDate.getUTCMonth() + 1;
    const d = shiftedDate.getUTCDate();
    const startMs = cairoWallClockToEpochMs(y, m, d, base.hour, base.minute, base.second);
    const endMs = startMs + durationMinutes * MS_PER_MINUTE;
    occurrences.push({
      startsAtIso: new Date(startMs).toISOString(),
      endsAtIso: new Date(endMs).toISOString(),
      cairoDate: `${y}-${pad2(m)}-${pad2(d)}`,
    });
  }

  return {
    dayOfWeek: base.dayOfWeek,
    startTime: `${pad2(base.hour)}:${pad2(base.minute)}:${pad2(base.second)}`,
    startsOn: occurrences[0]!.cairoDate,
    endsOn: occurrences[occurrences.length - 1]!.cairoDate,
    occurrences,
  };
}

/**
 * Finds the earliest 30-minute shifted slot free for both the target hall (using turnover buffers)
 * and the teacher (using exact wall-clock intervals with 0 buffer, matching Postgres GiST constraints).
 */
export function findNextFreeSessionSlot(input: {
  readonly requestedStartMs: number;
  readonly durationMinutes: number;
  readonly hallBufferMinutes: number;
  readonly hallSessions: readonly BufferedSessionInterval[];
  readonly teacherSessions: readonly TimeInterval[];
  readonly maxSteps?: number;
}): string | null {
  const maxSteps = input.maxSteps ?? 16;
  for (let step = 1; step <= maxSteps; step++) {
    const candidateStart = new Date(input.requestedStartMs + step * 30 * MS_PER_MINUTE);
    const candidateEnd = new Date(
      candidateStart.getTime() + input.durationMinutes * MS_PER_MINUTE
    );
    const hallCandidate: BufferedSessionInterval = {
      startsAt: candidateStart,
      endsAt: candidateEnd,
      bufferMinutes: input.hallBufferMinutes,
    };
    const teacherCandidate: BufferedSessionInterval = {
      startsAt: candidateStart,
      endsAt: candidateEnd,
      bufferMinutes: 0,
    };

    const hasHallConflict = input.hallSessions.some((s) =>
      doBufferedSessionsOverlap(hallCandidate, s)
    );
    const hasTeacherConflict = input.teacherSessions.some((s) =>
      doBufferedSessionsOverlap(teacherCandidate, {
        startsAt: s.startsAt,
        endsAt: s.endsAt,
        bufferMinutes: 0,
      })
    );

    if (!hasHallConflict && !hasTeacherConflict) {
      return candidateStart.toISOString();
    }
  }
  return null;
}
