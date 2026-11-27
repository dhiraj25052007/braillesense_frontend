import { useCallback, useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { submitLearningSession } from '../api';
import type { LearningSessionInput } from '../types';
import {
  findLocalDateBoundary,
  getActiveEnd,
  getLocalCalendarDate,
  IDLE_TIMEOUT_MS,
  makeSessionInput,
  type ActiveSegment,
} from '../services/learningSessionSegments';

const SESSION_QUEUE_KEY = 'braillesense_pending_learning_sessions';
const FLUSH_INTERVAL_MS = 60_000;

export function useLearningSessionTracker(
  activeModuleId: LearningSessionInput['moduleId'] | null,
  onSessionSubmitted?: () => void,
  childId: string | null = null,
) {
  const activeModule = childId ? activeModuleId : null;
  const activeModuleRef = useRef(activeModule);
  const activeChildRef = useRef(childId);
  const segmentRef = useRef<ActiveSegment | null>(null);
  const appStateRef = useRef<AppStateStatus>('active');
  const queueOperationRef = useRef<Promise<void>>(Promise.resolve());

  const processPendingSessions = useCallback(async (ownerChildId: string) => {
    try {
      let pending: LearningSessionInput[] = [];
      const queueKey = `${SESSION_QUEUE_KEY}:${ownerChildId}`;
      const stored = await AsyncStorage.getItem(queueKey);
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          pending = parsed as LearningSessionInput[];
        } else {
          throw new Error('Pending learning session queue is not an array.');
        }
      }

      while (pending.length > 0) {
        try {
          await submitLearningSession(pending[0]);
          onSessionSubmitted?.();
        } catch (error) {
          console.warn('Learning session submission will be retried:', error);
          break;
        }
        pending = pending.slice(1);
        await AsyncStorage.setItem(queueKey, JSON.stringify(pending));
      }
    } catch (error) {
      console.error('Could not process pending learning sessions:', error);
    }
  }, [onSessionSubmitted]);

  const queueOperation = useCallback((operation: () => Promise<void>) => {
    const queued = queueOperationRef.current.then(operation, operation);
    queueOperationRef.current = queued.catch(() => undefined);
    return queued;
  }, []);

  const flushPendingSessions = useCallback(
    () =>
      childId
        ? queueOperation(() => processPendingSessions(childId))
        : Promise.resolve(),
    [childId, processPendingSessions, queueOperation],
  );

  const enqueueSession = useCallback(
    (session: LearningSessionInput, ownerChildId: string) =>
      queueOperation(async () => {
        try {
          const queueKey = `${SESSION_QUEUE_KEY}:${ownerChildId}`;
          const stored = await AsyncStorage.getItem(queueKey);
          const pending: LearningSessionInput[] = stored
            ? JSON.parse(stored)
            : [];
          pending.push(session);
          await AsyncStorage.setItem(queueKey, JSON.stringify(pending));
          await processPendingSessions(ownerChildId);
        } catch (error) {
          console.error('Could not persist a learning session:', error);
        }
      }),
    [processPendingSessions, queueOperation],
  );

  const closeSegment = useCallback(
    async (timestamp: number, keepOpen: boolean) => {
      const segment = segmentRef.current;
      if (!segment) {
        return;
      }
      segmentRef.current = null;

      const activeEnd = getActiveEnd(timestamp, segment.lastActivityAt);
      let segmentStart = segment.startedAt;
      while (
        activeEnd > segmentStart &&
        getLocalCalendarDate(segmentStart, segment.timezone) !==
          getLocalCalendarDate(activeEnd, segment.timezone)
      ) {
        const boundary = findLocalDateBoundary(
          segmentStart,
          activeEnd,
          segment.timezone,
        );
        const session = makeSessionInput(segment, segmentStart, boundary - 1);
        if (session) {
          await enqueueSession(session, segment.childId);
        }
        segmentStart = boundary;
      }

      const lastSession = makeSessionInput(segment, segmentStart, activeEnd);
      if (lastSession) {
        await enqueueSession(lastSession, segment.childId);
      }

      if (
        keepOpen &&
        activeModuleRef.current === segment.moduleId &&
        timestamp <= segment.lastActivityAt + IDLE_TIMEOUT_MS &&
        segmentRef.current === null
      ) {
        segmentRef.current = {
          ...segment,
          startedAt: timestamp,
        };
      }
    },
    [enqueueSession],
  );

  const registerActivity = useCallback(
    (moduleOverride?: LearningSessionInput['moduleId']) => {
    if (!childId) {
      return;
    }
    if (moduleOverride) {
      activeModuleRef.current = moduleOverride;
    }
    const moduleId = activeModuleRef.current;
    const now = Date.now();
    if (!moduleId || appStateRef.current !== 'active') {
      return;
    }

    const current = segmentRef.current;
    if (
      current &&
      current.moduleId === moduleId &&
      now <= current.lastActivityAt + IDLE_TIMEOUT_MS
    ) {
      current.lastActivityAt = now;
      return;
    }

    if (current) {
      closeSegment(current.lastActivityAt + IDLE_TIMEOUT_MS, false).catch(
        (error) => console.error('Could not close idle learning session:', error),
      );
    }
    segmentRef.current = {
      startedAt: now,
      lastActivityAt: now,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      moduleId,
      childId,
    };
    },
    [childId, closeSegment],
  );

  useEffect(() => {
    const previousModule = activeModuleRef.current;
    if (
      previousModule === activeModule &&
      activeChildRef.current === childId
    ) {
      return;
    }
    activeModuleRef.current = activeModule;
    activeChildRef.current = childId;
    if (segmentRef.current) {
      closeSegment(Date.now(), false).catch((error) =>
        console.error('Could not close learning session:', error),
      );
    }
  }, [activeModule, childId, closeSegment]);

  useEffect(() => {
    flushPendingSessions().catch((error) =>
      console.error('Could not retry pending learning sessions:', error),
    );
    const intervalId = setInterval(() => {
      const segment = segmentRef.current;
      if (segment) {
        const now = Date.now();
        const active = now <= segment.lastActivityAt + IDLE_TIMEOUT_MS;
        closeSegment(now, active).catch((error) =>
          console.error('Could not flush active learning session:', error),
        );
      }
      flushPendingSessions().catch((error) =>
        console.error('Could not retry pending learning sessions:', error),
      );
    }, FLUSH_INTERVAL_MS);

    const appStateSubscription = AppState.addEventListener(
      'change',
      nextState => {
        const wasActive = appStateRef.current === 'active';
        appStateRef.current = nextState;
        if (wasActive && nextState !== 'active') {
          closeSegment(Date.now(), false).catch((error) =>
            console.error('Could not close background learning session:', error),
          );
        }
      },
    );

    return () => {
      clearInterval(intervalId);
      appStateSubscription.remove();
      if (segmentRef.current) {
        closeSegment(Date.now(), false).catch((error) =>
          console.error('Could not close learning session on unmount:', error),
        );
      }
    };
  }, [childId, closeSegment, flushPendingSessions]);

  return registerActivity;
}
