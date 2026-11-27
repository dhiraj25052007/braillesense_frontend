import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { IntegratedTestScreen } from '../../components/learn/IntegratedTestScreen';
import { LearnModuleGrid } from '../../components/learn/LearnModuleGrid';
import { LearnModuleScreen } from '../../components/learn/LearnModuleScreen';
import {
  buildLearnModules,
  type LearnModuleDefinition,
  type LearnModuleId,
} from '../../constants/learnModules';
import { useBle } from '../../hooks/useBle';
import {
  buildAlphabetCheckpointQuiz,
  type CheckpointQuiz,
} from '../../services/quizSession';
import type { Lesson } from '../../types';
import type { LearningModuleStatus } from '../../types';

export type LearnScreenProps = {
  lessons: Lesson[];
  loading: boolean;
  errorMessage: string;
  onRetry: () => void;
  completedItems: string[];
  onToggleComplete: (identifier: string) => Promise<void> | void;
  onMarkComplete?: (identifier: string) => Promise<void> | void;
  selectedLessonId?: string | null;
  onSelectLessonId?: (id: string) => void;
  onVerifyLesson?: (id: string) => Promise<Lesson | null>;
  moduleStatuses?: LearningModuleStatus[];
  onCompleteModule?: (moduleId: LearnModuleId) => Promise<void>;
  onLearningActivityChange?: (moduleId: LearnModuleId | null) => void;
  onLearningInteraction?: (moduleId: LearnModuleId) => void;
  initialModuleId?: LearnModuleId | null;
};

type LearnViewState = 'grid' | 'module' | 'test';

type ActiveCheckpointState = {
  quiz: CheckpointQuiz;
  endIndex: number;
  resumeIndex: number;
  isFinal: boolean;
};

export function LearnScreen({
  lessons,
  loading,
  errorMessage,
  onRetry,
  completedItems,
  onToggleComplete,
  onMarkComplete,
  onSelectLessonId,
  onVerifyLesson,
  moduleStatuses = [],
  onCompleteModule,
  onLearningActivityChange,
  onLearningInteraction,
  initialModuleId = null,
}: LearnScreenProps) {
  const modules = useMemo(() => buildLearnModules(lessons), [lessons]);

  const [view, setView] = useState<LearnViewState>(
    initialModuleId ? 'module' : 'grid',
  );
  const [activeModuleId, setActiveModuleId] = useState<LearnModuleId | null>(
    initialModuleId,
  );
  const [moduleIndices, setModuleIndices] = useState<
    Partial<Record<LearnModuleId, number>>
  >({});
  const [completedCheckpoints, setCompletedCheckpoints] = useState<number[]>(
    [],
  );
  const [activeCheckpoint, setActiveCheckpoint] =
    useState<ActiveCheckpointState | null>(null);
  const [moduleCompletedBanner, setModuleCompletedBanner] = useState(false);
  const [moduleCompletionError, setModuleCompletionError] = useState('');
  const [verifyingLesson, setVerifyingLesson] = useState(false);
  const [verificationError, setVerificationError] = useState('');
  const [lessonVerified, setLessonVerified] = useState(false);

  // Shared BLE state used on the module grid (LearnModuleScreen and IntegratedTestScreen
  // also consume the same shared BleContext / bleService singleton).
  const {
    status: bleStatus,
    deviceName: bleDeviceName,
    errorMessage: bleErrorMessage,
    lastSentLetter,
    connect: connectBle,
    disconnect: disconnectBle,
    clearError: clearBleError,
  } = useBle();

  const activeModule: LearnModuleDefinition | null = useMemo(() => {
    if (!activeModuleId) return null;
    return modules.find((m) => m.id === activeModuleId) ?? null;
  }, [modules, activeModuleId]);

  useEffect(() => {
    const activeModuleReady =
      view === 'module' &&
      !!activeModule &&
      activeModule.items.length > 0 &&
      !verifyingLesson &&
      lessonVerified &&
      !verificationError;
    const activeModuleForTest = view === 'test' && !!activeModule;
    const active =
      (activeModuleReady || activeModuleForTest) && activeModuleId
        ? activeModuleId
        : null;
    onLearningActivityChange?.(active);
    if (active) {
      onLearningInteraction?.(active);
    }
    return () => onLearningActivityChange?.(null);
  }, [
    view,
    activeModuleId,
    activeModule,
    verifyingLesson,
    lessonVerified,
    verificationError,
    onLearningActivityChange,
    onLearningInteraction,
  ]);

  const currentIndex = activeModule
    ? Math.min(
        Math.max(moduleIndices[activeModule.id] ?? 0, 0),
        Math.max(activeModule.items.length - 1, 0),
      )
    : 0;

  // Idempotent mark-learnt helper: never toggles an already-learnt item back off.
  const markItemLearnt = useCallback(
    async (identifier: string) => {
      if (!identifier) return;
      if (onMarkComplete) {
        await onMarkComplete(identifier);
        return;
      }
      if (!completedItems.includes(identifier)) {
        await onToggleComplete(identifier);
      }
    },
    [onMarkComplete, onToggleComplete, completedItems],
  );

  const primarySourceLessonId = activeModule?.sourceLessons[0]?._id;

  // Verify the module's backing backend lesson when opening a module.
  useEffect(() => {
    if (view !== 'module' || !primarySourceLessonId || !onVerifyLesson) {
      setVerifyingLesson(false);
      setVerificationError('');
      setLessonVerified(true);
      return;
    }

    let mounted = true;
    setVerifyingLesson(true);
    setVerificationError('');
    setLessonVerified(false);

    onVerifyLesson(primarySourceLessonId)
      .then((verified) => {
        if (!mounted) return;
        if (!verified) {
          setVerificationError(
            'This lesson is no longer available or has been unpublished.',
          );
        } else {
          setLessonVerified(true);
        }
      })
      .catch((err) => {
        if (!mounted) return;
        setVerificationError(
          err instanceof Error
            ? err.message
            : 'Could not verify lesson availability.',
        );
        setLessonVerified(false);
      })
      .finally(() => {
        if (mounted) {
          setVerifyingLesson(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [view, primarySourceLessonId, onVerifyLesson]);

  const handleSelectModule = useCallback(
    (moduleId: LearnModuleId) => {
      const status = moduleStatuses.find((item) => item.id === moduleId);
      if (
        (status && !status.unlocked) ||
        (!status && ['alphabets', 'numbers'].includes(moduleId))
      ) {
        return;
      }
      const targetMod = modules.find((m) => m.id === moduleId);
      const firstLessonId = targetMod?.sourceLessons[0]?._id;
      if (firstLessonId && onSelectLessonId) {
        onSelectLessonId(firstLessonId);
      }
      setActiveModuleId(moduleId);
      setModuleCompletedBanner(false);
      setModuleCompletionError('');
      setActiveCheckpoint(null);
      setVerificationError('');
      setLessonVerified(!firstLessonId || !onVerifyLesson);
      setVerifyingLesson(Boolean(firstLessonId && onVerifyLesson));
      setView('module');
    },
    [modules, moduleStatuses, onSelectLessonId, onVerifyLesson],
  );

  const handleBackToGrid = useCallback(() => {
    setActiveCheckpoint(null);
    setModuleCompletedBanner(false);
    setModuleCompletionError('');
    setVerificationError('');
    setView('grid');
  }, []);

  const handleSelectIndex = useCallback(
    (index: number) => {
      if (!activeModule) return;
      setModuleCompletedBanner(false);
      setModuleIndices((prev) => ({
        ...prev,
        [activeModule.id]: index,
      }));
    },
    [activeModule],
  );

  // Advancing via Next marks the item being left as learnt, and triggers the
  // integrated 5-item checkpoint quiz in the Alphabets module.
  const handleNext = useCallback(async () => {
    if (!activeModule || activeModule.items.length === 0) {
      return;
    }

    const items = activeModule.items;
    const currentItem = items[currentIndex];
    if (currentItem) {
      try {
        await markItemLearnt(currentItem.id);
        setModuleCompletionError('');
      } catch (error) {
        setModuleCompletionError(
          error instanceof Error ? error.message : 'Could not save this learning item.',
        );
        return;
      }
    }

    const isLast = currentIndex >= items.length - 1;

    if (activeModule.id === 'alphabets') {
      const isFiveStepBoundary = (currentIndex + 1) % 5 === 0;
      const alreadyPassedCheckpoint =
        completedCheckpoints.includes(currentIndex);

      if (isFiveStepBoundary && !alreadyPassedCheckpoint) {
        const batchStart = Math.max(0, currentIndex - 4);
        const batchItems = items.slice(batchStart, currentIndex + 1);
        const quiz = buildAlphabetCheckpointQuiz(batchItems, items, {
          shuffleQuestions: true,
        });
        setActiveCheckpoint({
          quiz,
          endIndex: currentIndex,
          resumeIndex: isLast ? currentIndex : currentIndex + 1,
          isFinal: isLast,
        });
        setView('test');
        return;
      }

      if (isLast && !isFiveStepBoundary && !alreadyPassedCheckpoint) {
        const batchStart = Math.floor(currentIndex / 5) * 5;
        const batchItems = items.slice(batchStart, currentIndex + 1);
        const quiz = buildAlphabetCheckpointQuiz(batchItems, items, {
          shuffleQuestions: true,
        });
        setActiveCheckpoint({
          quiz,
          endIndex: currentIndex,
          resumeIndex: currentIndex,
          isFinal: true,
        });
        setView('test');
        return;
      }
    }

    if (!isLast) {
      setModuleCompletedBanner(false);
      setModuleIndices((prev) => ({
        ...prev,
        [activeModule.id]: currentIndex + 1,
      }));
    } else {
      try {
        await onCompleteModule?.(activeModule.id);
        setModuleCompletionError('');
        setModuleCompletedBanner(true);
      } catch (error) {
        setModuleCompletionError(
          error instanceof Error ? error.message : 'Could not save module completion.',
        );
        setModuleCompletedBanner(false);
      }
    }
  }, [activeModule, currentIndex, completedCheckpoints, markItemLearnt, onCompleteModule]);

  // Previous navigates backwards without marking the current item as learnt.
  const handlePrevious = useCallback(() => {
    if (!activeModule || currentIndex <= 0) {
      return;
    }
    setModuleCompletedBanner(false);
    setModuleIndices((prev) => ({
      ...prev,
      [activeModule.id]: currentIndex - 1,
    }));
  }, [activeModule, currentIndex]);

  const handleCompleteTest = useCallback(async () => {
    if (!activeCheckpoint || !activeModule) {
      setView('module');
      return;
    }

    const { endIndex, resumeIndex, isFinal } = activeCheckpoint;
    setCompletedCheckpoints((prev) =>
      prev.includes(endIndex) ? prev : [...prev, endIndex],
    );
    setModuleIndices((prev) => ({
      ...prev,
      [activeModule.id]: resumeIndex,
    }));
    setModuleCompletedBanner(isFinal);
    setActiveCheckpoint(null);
    setView('module');
    if (isFinal) {
      try {
        await onCompleteModule?.(activeModule.id);
        setModuleCompletionError('');
      } catch (error) {
        setModuleCompletionError(
          error instanceof Error ? error.message : 'Could not save module completion.',
        );
        setModuleCompletedBanner(false);
      }
    }
  }, [activeCheckpoint, activeModule, onCompleteModule]);

  const handleExitTest = useCallback(() => {
    setActiveCheckpoint(null);
    setView('module');
  }, []);

  if (view === 'test' && activeCheckpoint && activeModule) {
    const nextItem = !activeCheckpoint.isFinal
      ? activeModule.items[activeCheckpoint.resumeIndex]
      : undefined;
    return (
      <IntegratedTestScreen
        quiz={activeCheckpoint.quiz}
        nextAlphabetLabel={nextItem?.character ?? null}
        onCompleteTest={handleCompleteTest}
        onExitTest={handleExitTest}
      />
    );
  }

  if (view === 'module' && activeModule) {
    return (
      <LearnModuleScreen
        module={activeModule}
        currentIndex={currentIndex}
        completedItems={completedItems}
        moduleCompletedBanner={moduleCompletedBanner}
        moduleCompletionError={moduleCompletionError}
        verifyingLesson={verifyingLesson}
        verificationError={verificationError}
        onBackToGrid={handleBackToGrid}
        onRetry={onRetry}
        onSelectIndex={handleSelectIndex}
        onNext={handleNext}
        onPrevious={handlePrevious}
        onToggleItemComplete={onToggleComplete}
        onLearningInteraction={() => {
          if (activeModuleId) {
            onLearningInteraction?.(activeModuleId);
          }
        }}
      />
    );
  }

  return (
    <LearnModuleGrid
      modules={modules}
      completedItems={completedItems}
      moduleStatuses={moduleStatuses}
      loading={loading}
      errorMessage={errorMessage}
      onRetry={onRetry}
      onSelectModule={handleSelectModule}
      bleStatus={bleStatus}
      bleDeviceName={bleDeviceName}
      bleErrorMessage={bleErrorMessage}
      lastSentLetter={lastSentLetter}
      onConnectBle={connectBle}
      onDisconnectBle={disconnectBle}
      onClearBleError={clearBleError}
    />
  );
}
