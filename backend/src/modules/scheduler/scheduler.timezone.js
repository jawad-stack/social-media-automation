import { MIN_PLATFORM_GAP_HOURS } from './scheduler.config.js';

/**
 * Utilities for converting wall-clock schedules in an IANA timezone (e.g. Asia/Karachi)
 * into exact UTC Date instances without extra external timezone dependencies.
 */

function getZonedParts(date, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((part) => [part.type, part.value])
  );

  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    weekday: weekdayMap[parts.weekday],
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/**
 * Return canonical YYYY-MM-DD calendar date string for a timestamp in an IANA timezone.
 */
export function getDateKeyInTimeZone(date, timeZone = 'Asia/Karachi') {
  const parts = getZonedParts(new Date(date), timeZone);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

/**
 * Convert a local date+time in `timeZone` into a UTC Date.
 * Uses iterative offset refinement so DST transitions (if any) resolve accurately.
 */
export function zonedWallClockToUtc({ year, month, day, hour, minute }, timeZone) {
  const naiveUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let candidate = new Date(naiveUtcMs);

  for (let i = 0; i < 2; i += 1) {
    const actual = getZonedParts(candidate, timeZone);
    const actualAsUtcMs = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      0,
      0
    );
    const diffMs = naiveUtcMs - actualAsUtcMs;
    if (diffMs === 0) break;
    candidate = new Date(candidate.getTime() + diffMs);
  }

  return candidate;
}

/**
 * Calculate the next `count` open UTC schedule slots for a brand/platform based on its
 * `postingDays` (0=Sun..6=Sat), `postingTime` ("HH:MM"), and `timezone`.
 * Enforces both optional 1-post-per-day within the lane AND a minimum hour gap (`minGapHours`,
 * default 6h) against all occupied timestamps on the same platform.
 */
export function computeNextScheduleSlots({
  postingDays = [1, 3, 5],
  postingTime = '09:00',
  timezone = 'Asia/Karachi',
  fromDate = new Date(),
  count = 3,
  occupiedTimestamps = [],
  occupiedGapTimestamps = [],
  minGapHours = MIN_PLATFORM_GAP_HOURS,
  fallbackHours = [],
  enforceDailyLimit = true,
  lookaheadDays = 35,
}) {
  if (!Array.isArray(postingDays) || postingDays.length === 0) {
    throw new Error('Brand postingDays must contain at least one weekday (0-6)');
  }

  const [hourStr, minuteStr] = postingTime.split(':');
  const hour = Number(hourStr);
  const minute = Number(minuteStr);
  const allowedDays = new Set(postingDays);
  const minGapMs = Math.max(0, Number(minGapHours) || 0) * 60 * 60 * 1000;

  const occupiedDayKeys = new Set(
    occupiedTimestamps.filter(Boolean).map((d) => getDateKeyInTimeZone(d, timezone))
  );
  const occupiedInstants = [...occupiedTimestamps, ...occupiedGapTimestamps]
    .filter(Boolean)
    .map((d) => new Date(d).getTime())
    .filter((ms) => Number.isFinite(ms));

  const satisfiesMinGap = (candidateMs) => {
    if (minGapMs <= 0) return true;
    return occupiedInstants.every((existingMs) => Math.abs(candidateMs - existingMs) >= minGapMs);
  };

  const slots = [];
  const startParts = getZonedParts(fromDate, timezone);
  const baseUtcDay = Date.UTC(startParts.year, startParts.month - 1, startParts.day);
  const candidateHours = [hour, ...fallbackHours.filter((h) => Number.isInteger(h) && h !== hour)];

  for (let dayOffset = 0; dayOffset < lookaheadDays && slots.length < count; dayOffset += 1) {
    const probe = new Date(baseUtcDay + dayOffset * 24 * 60 * 60 * 1000);
    const year = probe.getUTCFullYear();
    const month = probe.getUTCMonth() + 1;
    const day = probe.getUTCDate();
    const weekday = probe.getUTCDay();

    if (!allowedDays.has(weekday)) continue;

    for (const candidateHour of candidateHours) {
      const candidateMinute = candidateHour === hour ? minute : 0;
      const slotUtc = zonedWallClockToUtc(
        { year, month, day, hour: candidateHour, minute: candidateMinute },
        timezone
      );
      if (slotUtc.getTime() <= fromDate.getTime() + 60 * 1000) continue;

      const dayKey = getDateKeyInTimeZone(slotUtc, timezone);
      if (enforceDailyLimit && occupiedDayKeys.has(dayKey)) break;
      if (!satisfiesMinGap(slotUtc.getTime())) continue;

      slots.push(slotUtc);
      occupiedInstants.push(slotUtc.getTime());
      if (enforceDailyLimit) {
        occupiedDayKeys.add(dayKey);
      }
      break;
    }
  }

  return slots;
}
