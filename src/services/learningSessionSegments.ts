import type { LearningSessionInput } from '../types';

export const IDLE_TIMEOUT_MS = 60_000;

export type ActiveSegment = {
  startedAt: number;
  lastActivityAt: number;
  timezone: string;
  moduleId: LearningSessionInput['moduleId'];
  childId: string;
};

export function getLocalCalendarDate(timestamp: number, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(timestamp);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function findLocalDateBoundary(
  startAt: number,
  endAt: number,
  timezone: string,
): number {
  const startDate = getLocalCalendarDate(startAt, timezone);
  let low = startAt + 1;
  let high = endAt;

  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (getLocalCalendarDate(middle, timezone) === startDate) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

export function makeSessionInput(
  segment: ActiveSegment,
  startedAt: number,
  endedAt: number,
): LearningSessionInput | null {
  const activeDurationSeconds = Math.floor((endedAt - startedAt) / 1000);
  if (activeDurationSeconds < 1) {
    return null;
  }
  const randomPart = Math.random().toString(36).slice(2, 10);
  return {
    idempotencyKey: `learn-${startedAt}-${randomPart}`,
    startedAt: new Date(startedAt).toISOString(),
    endedAt: new Date(endedAt).toISOString(),
    activeDurationSeconds,
    timezone: segment.timezone,
    moduleId: segment.moduleId,
  };
}

export function getActiveEnd(
  timestamp: number,
  lastActivityAt: number,
): number {
  return Math.min(timestamp, lastActivityAt + IDLE_TIMEOUT_MS);
}
