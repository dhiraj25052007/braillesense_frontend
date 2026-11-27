import {
  findLocalDateBoundary,
  getActiveEnd,
  getLocalCalendarDate,
  makeSessionInput,
} from '../src/services/learningSessionSegments';

describe('learning session segment helpers', () => {
  test('splits a segment at the learner local midnight', () => {
    const start = Date.parse('2025-03-09T04:59:30.000Z');
    const end = Date.parse('2025-03-09T05:00:30.000Z');
    const boundary = findLocalDateBoundary(start, end, 'America/New_York');

    expect(new Date(boundary).toISOString()).toBe('2025-03-09T05:00:00.000Z');
    expect(getLocalCalendarDate(start, 'America/New_York')).toBe('2025-03-08');
    expect(getLocalCalendarDate(boundary, 'America/New_York')).toBe('2025-03-09');
  });

  test('caps counted time at the idle timeout and emits stable session data', () => {
    const start = Date.parse('2025-03-01T10:00:00.000Z');
    const lastActivity = start + 10_000;
    expect(getActiveEnd(start + 120_000, lastActivity)).toBe(start + 70_000);

    const session = makeSessionInput(
      {
        startedAt: start,
        lastActivityAt: lastActivity,
        timezone: 'UTC',
        moduleId: 'practice',
        childId: 'child-1',
      },
      start,
      start + 45_000,
    );
    expect(session).toMatchObject({
      startedAt: new Date(start).toISOString(),
      endedAt: new Date(start + 45_000).toISOString(),
      activeDurationSeconds: 45,
      timezone: 'UTC',
      moduleId: 'practice',
    });
    expect(session?.idempotencyKey).toMatch(/^learn-\d+-[a-z0-9]+$/);
  });
});
