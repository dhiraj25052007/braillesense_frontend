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
  buildCheckpointQuiz,
  type CheckpointQuiz,
} from '../../services/quizSession';
import type { Lesson, PreferredLanguage } from '../../types';
import type { HardwareCommand } from '../../constants/ble';
import type {
  LearningModulePosition,
  LearningModuleStatus,
  LearningCheckpoint,
  LearningCheckpointAnswer,
} from '../../types';

export type LearnScreenProps = {
  lessons: Lesson[];
  preferredLanguage?: PreferredLanguage;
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
  modulePositions?: LearningModulePosition[];
  onSaveModulePosition?: (
    moduleId: LearnModuleId,
    currentIndex: number,
    currentItemId: string | null,
    completed: boolean,
    checkpoint?: LearningCheckpoint | null,
  ) => Promise<void>;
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
  preferredLanguage = 'English',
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
  modulePositions = [],
  onSaveModulePosition,
}: LearnScreenProps) {
  const modules = useMemo(
    () => buildLearnModules(lessons, preferredLanguage),
    [lessons, preferredLanguage],
  );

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
  const [physicalTestCommand, setPhysicalTestCommand] = useState<{
    command: 'NEXT' | 'BACK' | 'REPEAT';
    nonce: number;
  } | null>(null);

  useEffect(() => {
    if (modulePositions.length === 0) return;
    setModuleIndices((previous) => {
      const restored = { ...previous };
      for (const position of modulePositions) {
        if (restored[position.moduleId] === undefined) {
          restored[position.moduleId] = position.currentIndex;
        }
      }
      return restored;
    });
  }, [modulePositions]);

  // Shared BLE state used on the module grid (LearnModuleScreen and IntegratedTestScreen
  // also consume the same shared BleContext / bleService singleton).
  const handleLearnHardwareCommand = useCallback((command: HardwareCommand) => {
    if (view !== 'test') return;
    if (command === 'NEXT' || command === 'BACK' || command === 'REPEAT') {
      setPhysicalTestCommand((previous) => ({
        command,
        nonce: (previous?.nonce ?? 0) + 1,
      }));
    }
  }, [view]);

  const {
    status: bleStatus,
    deviceName: bleDeviceName,
    errorMessage: bleErrorMessage,
    lastSentLetter,
    connect: connectBle,
    disconnect: disconnectBle,
    clearError: clearBleError,
  } = useBle({ onHardwareCommand: handleLearnHardwareCommand });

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

  const saveCurrentPosition = useCallback(
    (module: LearnModuleDefinition, index: number) => {
      if (!onSaveModulePosition) return;
      const item = module.items[index];
      const status = moduleStatuses.find((entry) => entry.id === module.id);
      onSaveModulePosition(
        module.id,
        index,
        item?.id ?? null,
        status?.completed ?? false,
      ).catch(() => {});
    },
    [moduleStatuses, onSaveModulePosition],
  );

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
      const savedPosition = modulePositions.find(
        (position) => position.moduleId === moduleId,
      );
      if (
        savedPosition?.checkpoint &&
        !savedPosition.checkpoint.completed &&
        savedPosition.checkpoint.itemIds.length === 5
      ) {
        const batchItems = targetMod?.items.filter((item) =>
          savedPosition.checkpoint?.itemIds.includes(item.id),
        ) ?? [];
        if (batchItems.length === 5) {
          const quiz = buildCheckpointQuiz(
            batchItems,
            moduleId as 'alphabets' | 'numbers',
            { shuffleQuestions: false },
          );
          setActiveCheckpoint({
            quiz,
            endIndex: targetMod?.items.findIndex((item) => item.id === batchItems[4].id) ?? 4,
            resumeIndex: savedPosition.currentIndex,
            isFinal: savedPosition.currentIndex >= (targetMod?.items.length ?? 1) - 1,
          });
          setView('test');
          return;
        }
      }
      setView('module');
    },
    [modules, moduleStatuses, onSelectLessonId, onVerifyLesson, modulePositions],
  );

  const handleBackToGrid = useCallback(() => {
    if (activeModule) {
      saveCurrentPosition(activeModule, currentIndex);
    }
    setActiveCheckpoint(null);
    setModuleCompletedBanner(false);
    setModuleCompletionError('');
    setVerificationError('');
    setView('grid');
  }, [activeModule, currentIndex, saveCurrentPosition]);

  const handleSelectIndex = useCallback(
    (index: number) => {
      if (!activeModule) return;
      setModuleCompletedBanner(false);
      setModuleIndices((prev) => ({
        ...prev,
        [activeModule.id]: index,
      }));
      saveCurrentPosition(activeModule, index);
    },
    [activeModule, saveCurrentPosition],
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

    if (activeModule.id === 'alphabets' || activeModule.id === 'numbers') {
      const batchStart = Math.floor(currentIndex / 5) * 5;
      const batchItems = items.slice(batchStart, batchStart + 5);
      const alreadyPassedCheckpoint = completedCheckpoints.includes(batchStart);
      const distinctLearnedInBatch = batchItems.filter(
        (item) =>
          completedItems.includes(item.id) ||
          item.id === currentItem?.id,
      ).length;

      if (
        !alreadyPassedCheckpoint &&
        distinctLearnedInBatch === 5 &&
        batchItems.length === 5
      ) {
        const quiz = buildCheckpointQuiz(
          batchItems,
          activeModule.id,
          { shuffleQuestions: false },
        );
        setActiveCheckpoint({
          quiz,
          endIndex: batchStart + 4,
          resumeIndex: Math.min(batchStart + 5, items.length - 1),
          isFinal: batchStart + 5 >= items.length,
        });
        setCompletedCheckpoints((prev) =>
          prev.includes(batchStart) ? prev : [...prev, batchStart],
        );
        const checkpoint: LearningCheckpoint = {
          batchId: quiz.id,
          itemIds: quiz.questions.map((question) =>
            batchItems.find((item) => item.character === question.targetCharacter)?.id ??
            '',
          ).filter(Boolean),
          questionOrder: quiz.questions.map((question) => question._id),
          currentQuestionIndex: 0,
          answers: quiz.questions.map((question) =>
            batchItems.find((item) => item.character === question.targetCharacter)
              ? {
                  questionId: question._id,
                  itemId:
                    batchItems.find(
                      (item) => item.character === question.targetCharacter,
                    )?.id ?? '',
                  status: 'pending',
                }
              : null,
          ).filter((answer): answer is LearningCheckpointAnswer => Boolean(answer)),
          completed: false,
          introductionShown: true,
          lastUpdatedAt: new Date().toISOString(),
        };
        void onSaveModulePosition?.(
          activeModule.id,
          Math.min(batchStart + 5, items.length - 1),
          items[Math.min(batchStart + 5, items.length - 1)]?.id ?? currentItem?.id ?? null,
          false,
          checkpoint,
        ).catch(() => {});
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
      saveCurrentPosition(activeModule, currentIndex + 1);
    } else {
      try {
        await onCompleteModule?.(activeModule.id);
        await onSaveModulePosition?.(
          activeModule.id,
          currentIndex,
          currentItem?.id ?? null,
          true,
        );
        setModuleCompletionError('');
        setModuleCompletedBanner(true);
      } catch (error) {
        setModuleCompletionError(
          error instanceof Error ? error.message : 'Could not save module completion.',
        );
        setModuleCompletedBanner(false);
      }
    }
  }, [activeModule, currentIndex, completedCheckpoints, markItemLearnt, onCompleteModule, onSaveModulePosition, saveCurrentPosition, completedItems]);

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
    saveCurrentPosition(activeModule, currentIndex - 1);
  }, [activeModule, currentIndex, saveCurrentPosition]);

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
    saveCurrentPosition(activeModule, resumeIndex);
    setModuleCompletedBanner(isFinal);
    setActiveCheckpoint(null);
    setView('module');
    const savedPosition = modulePositions.find(
      (position) => position.moduleId === activeModule.id,
    );
    if (savedPosition?.checkpoint) {
      void onSaveModulePosition?.(
        activeModule.id,
        resumeIndex,
        activeModule.items[resumeIndex]?.id ?? null,
        false,
        { ...savedPosition.checkpoint, completed: true },
      ).catch(() => {});
    }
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
  }, [activeCheckpoint, activeModule, onCompleteModule, saveCurrentPosition, modulePositions, onSaveModulePosition]);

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
        preferredLanguage={preferredLanguage}
        nextItemLabel={nextItem?.character ?? null}
        onCompleteTest={handleCompleteTest}
        onExitTest={handleExitTest}
        physicalCommand={physicalTestCommand}
        checkpoint={
          modulePositions.find((position) => position.moduleId === activeModule.id)
            ?.checkpoint ?? null
        }
        onCheckpointChange={(checkpoint) => {
          void onSaveModulePosition?.(
            activeModule.id,
            currentIndex,
            activeModule.items[currentIndex]?.id ?? null,
            false,
            checkpoint,
          ).catch(() => {});
        }}
      />
    );
  }

  if (view === 'module' && activeModule) {
    return (
      <LearnModuleScreen
        module={activeModule}
        preferredLanguage={preferredLanguage}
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
      preferredLanguage={preferredLanguage}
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
