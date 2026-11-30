import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BrailleCell } from '../BrailleCell';
import { Colors } from '../../constants/theme';
import { useBle } from '../../hooks/useBle';
import { useQuizVoice } from '../../hooks/useQuizVoice';
import {
  validateCheckpointAnswer,
  type CheckpointQuiz,
} from '../../services/quizSession';
import {
  speakTestFeedback,
  speakTestResult,
  stopSpeaking,
} from '../../services/voiceService';
import type { LearningCheckpoint } from '../../types';
import type { PreferredLanguage } from '../../types';
import { learnMessage } from '../../constants/learnLocales';
import { actionIcons } from '../../assets/icons';

export type IntegratedTestScreenProps = {
  quiz: CheckpointQuiz;
  preferredLanguage: PreferredLanguage;
  nextItemLabel: string | null;
  onCompleteTest: () => void;
  onExitTest: () => void;
  checkpoint?: LearningCheckpoint | null;
  onCheckpointChange?: (checkpoint: LearningCheckpoint) => void;
  physicalCommand?: {
    command: 'NEXT' | 'BACK' | 'REPEAT';
    nonce: number;
  } | null;
};

type QuestionCheckState = 'pending' | 'correct' | 'incorrect';

export function IntegratedTestScreen({
  quiz,
  preferredLanguage,
  nextItemLabel,
  onCompleteTest,
  onExitTest,
  checkpoint,
  onCheckpointChange,
  physicalCommand,
}: IntegratedTestScreenProps) {
  const [questionIndex, setQuestionIndex] = useState(
    checkpoint?.currentQuestionIndex ?? 0,
  );
  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<string, string | null>
  >({});
  const [checkStates, setCheckStates] = useState<
    Record<string, QuestionCheckState>
  >(() =>
    Object.fromEntries(
      (checkpoint?.answers ?? []).map((answer) => [
        answer.questionId,
        answer.status === 'correct'
          ? 'correct'
          : answer.status === 'wrong'
            ? 'incorrect'
            : 'pending',
      ]),
    ),
  );
  const [correctHistory, setCorrectHistory] = useState<Record<string, boolean>>(
    {},
  );
  const [showSummary, setShowSummary] = useState(false);
  const processedPhysicalNonceRef = useRef<number>(0);

  const questions = quiz.questions;
  const currentQ = questions[questionIndex];
  const saveCheckpoint = useCallback((
    index: number,
    answers: LearningCheckpoint['answers'],
    completed = false,
  ) => {
    onCheckpointChange?.({
      batchId: quiz.id,
      itemIds: checkpoint?.itemIds ?? quiz.questions.map((question) =>
        `item_${question.targetCharacter}`,
      ),
      questionOrder: quiz.questions.map((question) => question._id),
      currentQuestionIndex: index,
      answers,
      completed,
      introductionShown: true,
      lastUpdatedAt: new Date().toISOString(),
    });
  }, [checkpoint?.itemIds, onCheckpointChange, quiz]);
  const isLastQuestion = questionIndex === questions.length - 1;
  const selectedOptionId = currentQ ? selectedAnswers[currentQ._id] ?? null : null;
  const checkState: QuestionCheckState = currentQ
    ? checkStates[currentQ._id] ?? 'pending'
    : 'pending';

  const handleOptionMatched = useCallback(
    (questionId: string, optionId: string) => {
      setSelectedAnswers((prev) => ({
        ...prev,
        [questionId]: optionId,
      }));
      setCheckStates((prev) => ({
        ...prev,
        [questionId]: 'pending',
      }));
    },
    [],
  );

  const {
    voiceLanguage,
    voiceAnswerFeedback,
    setVoiceAnswerFeedback,
    voiceAnswerSuccess,
    clearVoiceFeedback,
    isListeningAnswer,
    startListeningAnswer,
    stopListeningAnswer,
    voiceError,
    sttAvailable,
  } = useQuizVoice({
    currentQuestion: currentQ,
    preferredLanguage,
    onOptionMatched: handleOptionMatched,
    speakOnMatch: true,
    autoRestart: true,
  });

  // Ensure any LearnScreen TTS stops on mount/unmount so microphone isn't blocked.
  useEffect(() => {
    stopSpeaking().catch(() => {});
    return () => {
      stopSpeaking().catch(() => {});
      stopListeningAnswer().catch(() => {});
    };
  }, [stopListeningAnswer]);

  // BLE integration: transmit the current question's pattern once per question.
  const { status: bleStatus, sendBrailleLetter, sendBraillePattern } = useBle();

  const lastSentQuestionKeyRef = useRef<string | null>(null);
  const prevBleStatusRef = useRef(bleStatus);

  useEffect(() => {
    if (showSummary || !currentQ) {
      return;
    }
    if (bleStatus !== 'connected') {
      prevBleStatusRef.current = bleStatus;
      lastSentQuestionKeyRef.current = null;
      return;
    }
    if (prevBleStatusRef.current !== 'connected') {
      prevBleStatusRef.current = 'connected';
      lastSentQuestionKeyRef.current = null;
    }

    const qKey = `${quiz.id}:${currentQ._id}`;
    if (lastSentQuestionKeyRef.current === qKey) {
      return;
    }
    lastSentQuestionKeyRef.current = qKey;

    if (currentQ.questionType === 'number') {
      sendBraillePattern([3, 4, 5, 6])
        .then(() => sendBraillePattern(currentQ.braillePattern[0] ?? []))
        .catch(() => {});
    } else {
      sendBrailleLetter(currentQ.targetCharacter).catch(() => {});
    }
  }, [bleStatus, quiz.id, currentQ, showSummary, sendBrailleLetter, sendBraillePattern]);

  // Auto-start STT once per question (preventing overlapping sessions)
  const isListeningRef = useRef(isListeningAnswer);
  useEffect(() => {
    isListeningRef.current = isListeningAnswer;
  }, [isListeningAnswer]);

  const autoListenStartedKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (showSummary || !currentQ || !sttAvailable) {
      return;
    }
    const qKey = `${quiz.id}:${currentQ._id}`;
    if (autoListenStartedKeyRef.current === qKey) {
      return;
    }

    const timer = setTimeout(() => {
      if (autoListenStartedKeyRef.current !== qKey && !isListeningRef.current) {
        autoListenStartedKeyRef.current = qKey;
        speakTestFeedback(
          learnMessage(preferredLanguage, 'guessCharacter'),
          voiceLanguage,
        )
          .then(() => startListeningAnswer())
          .catch(() => {});
      }
    }, 200);

    return () => {
      clearTimeout(timer);
    };
  }, [quiz.id, currentQ, showSummary, sttAvailable, startListeningAnswer, voiceLanguage, preferredLanguage]);

  const handleSelectOption = (optionId: string) => {
    if (!currentQ) return;
    setSelectedAnswers((prev) => ({
      ...prev,
      [currentQ._id]: prev[currentQ._id] === optionId ? null : optionId,
    }));
    setCheckStates((prev) => ({
      ...prev,
      [currentQ._id]: 'pending',
    }));
    setVoiceAnswerFeedback('');
  };

  const handleCheckAnswer = useCallback(async () => {
    if (!currentQ) return;
    await stopListeningAnswer().catch(() => {});

    const validation = validateCheckpointAnswer(currentQ, selectedOptionId);
    if (!validation.isAnswered) {
      return;
    }

    if (validation.isCorrect) {
      setCheckStates((prev) => ({
        ...prev,
        [currentQ._id]: 'correct',
      }));
      setCorrectHistory((prev) => ({
        ...prev,
        [currentQ._id]: true,
      }));
      saveCheckpoint(questionIndex, questions.map((question) => ({
        questionId: question._id,
        itemId: checkpoint?.itemIds.find((id) => id.includes(question.targetCharacter)) ?? `item_${question.targetCharacter}`,
        status: question._id === currentQ._id ? 'correct' : (
          checkStates[question._id] === 'correct' ? 'correct'
            : checkStates[question._id] === 'incorrect' ? 'wrong'
              : 'skipped'
        ),
      })), false);
      const feedbackKey = currentQ.questionType === 'number'
        ? 'correctSpokenNumber'
        : 'correctSpokenLetter';
      const msg = learnMessage(preferredLanguage, feedbackKey, {
        label: validation.correctLabel,
      });
      await speakTestFeedback(msg, voiceLanguage);
    } else {
      setCheckStates((prev) => ({
        ...prev,
        [currentQ._id]: 'incorrect',
      }));
      saveCheckpoint(questionIndex, questions.map((question) => ({
        questionId: question._id,
        itemId: checkpoint?.itemIds.find((id) => id.includes(question.targetCharacter)) ?? `item_${question.targetCharacter}`,
        status: question._id === currentQ._id
          ? 'wrong'
          : checkStates[question._id] === 'correct'
            ? 'correct'
            : checkStates[question._id] === 'incorrect'
              ? 'wrong'
              : 'skipped',
      })), false);
      const msg = learnMessage(preferredLanguage, 'incorrectSpoken');
      await speakTestFeedback(msg, voiceLanguage);
    }
  }, [currentQ, selectedOptionId, stopListeningAnswer, saveCheckpoint, questionIndex, questions, checkpoint, checkStates, voiceLanguage, preferredLanguage]);

  const handleTryAgain = async () => {
    if (!currentQ) return;
    setSelectedAnswers((prev) => ({
      ...prev,
      [currentQ._id]: null,
    }));
    setCheckStates((prev) => ({
      ...prev,
      [currentQ._id]: 'pending',
    }));
    clearVoiceFeedback();
    if (sttAvailable) {
      await startListeningAnswer();
    }
  };

  useEffect(() => {
    if (selectedOptionId && checkState === 'pending' && currentQ) {
      const timer = setTimeout(() => {
        handleCheckAnswer().catch(() => {});
      }, 300);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [selectedOptionId, checkState, currentQ, handleCheckAnswer]);

  const handleAdvanceQuestion = useCallback(async () => {
    await stopListeningAnswer().catch(() => {});
    clearVoiceFeedback();

    const answerStatusForQuestion =
      checkStates[currentQ._id] === 'correct'
        ? 'correct'
        : checkStates[currentQ._id] === 'incorrect'
          ? 'wrong'
          : 'skipped';
    if (answerStatusForQuestion === 'skipped') {
      await speakTestFeedback(
        learnMessage(preferredLanguage, 'skippedSpoken'),
        voiceLanguage,
      );
    }
    const answers: LearningCheckpoint['answers'] = questions.map((question) =>
      question._id === currentQ._id
        ? {
            questionId: question._id,
            itemId:
              checkpoint?.itemIds.find((itemId) =>
                itemId.includes(question.targetCharacter),
              ) ?? `item_${question.targetCharacter}`,
            status: answerStatusForQuestion,
          }
        : {
            questionId: question._id,
            itemId:
              checkpoint?.itemIds.find((itemId) =>
                itemId.includes(question.targetCharacter),
              ) ?? `item_${question.targetCharacter}`,
            status:
              checkStates[question._id] === 'correct'
                ? 'correct'
                : checkStates[question._id] === 'incorrect'
                  ? 'wrong'
                  : 'skipped',
          },
    );

    if (!isLastQuestion) {
      const nextIndex = questionIndex + 1;
      setQuestionIndex(nextIndex);
      saveCheckpoint(nextIndex, answers, false);
      return;
    }

    const total = questions.length;
    const correctCount = questions.filter((q) => correctHistory[q._id]).length;
    const percentage = total > 0 ? Math.round((correctCount / total) * 100) : 0;

    setShowSummary(true);
    saveCheckpoint(questionIndex, answers, true);
    speakTestResult(
      correctCount,
      total,
      correctCount,
      total,
      percentage,
      voiceLanguage,
    ).catch(() => {});
  }, [
    stopListeningAnswer,
    clearVoiceFeedback,
    checkStates,
    currentQ,
    questions,
    checkpoint,
    isLastQuestion,
    questionIndex,
    saveCheckpoint,
    correctHistory,
    voiceLanguage,
    preferredLanguage,
  ]);

  const handleRetake = () => {
    stopSpeaking().catch(() => {});
    setSelectedAnswers({});
    setCheckStates({});
    setCorrectHistory({});
    setQuestionIndex(0);
    setShowSummary(false);
    lastSentQuestionKeyRef.current = null;
    autoListenStartedKeyRef.current = null;
    clearVoiceFeedback();
  };

  const handleBackQuestion = useCallback(async () => {
    if (questionIndex <= 0) return;
    await stopListeningAnswer().catch(() => {});
    clearVoiceFeedback();
    const previousIndex = questionIndex - 1;
    setQuestionIndex(previousIndex);
    saveCheckpoint(previousIndex, questions.map((question) => ({
      questionId: question._id,
      itemId:
        checkpoint?.itemIds.find((id) => id.includes(question.targetCharacter)) ??
        `item_${question.targetCharacter}`,
      status: checkStates[question._id] === 'correct'
        ? 'correct'
        : checkStates[question._id] === 'incorrect'
          ? 'wrong'
          : 'skipped',
    })), false);
  }, [questionIndex, stopListeningAnswer, clearVoiceFeedback, saveCheckpoint, questions, checkpoint, checkStates]);

  const repeatQuestion = useCallback(async () => {
    await stopListeningAnswer().catch(() => {});
    await speakTestFeedback(
      learnMessage(preferredLanguage, 'guessCharacter'),
      voiceLanguage,
    );
    if (currentQ?.questionType === 'number') {
      await sendBraillePattern([3, 4, 5, 6]).catch(() => {});
      await sendBraillePattern(currentQ.braillePattern[0] ?? []).catch(() => {});
    } else if (currentQ) {
      await sendBrailleLetter(currentQ.targetCharacter).catch(() => {});
    }
    await startListeningAnswer().catch(() => {});
  }, [stopListeningAnswer, voiceLanguage, preferredLanguage, currentQ, sendBraillePattern, sendBrailleLetter, startListeningAnswer]);

  useEffect(() => {
    if (
      !physicalCommand ||
      processedPhysicalNonceRef.current === physicalCommand.nonce
    ) return;
    processedPhysicalNonceRef.current = physicalCommand.nonce;
    if (physicalCommand.command === 'NEXT') {
      handleAdvanceQuestion().catch(() => {});
    } else if (physicalCommand.command === 'BACK') {
      handleBackQuestion().catch(() => {});
    } else if (physicalCommand.command === 'REPEAT') {
      repeatQuestion().catch(() => {});
    }
  }, [physicalCommand, handleAdvanceQuestion, handleBackQuestion, repeatQuestion]);

  if (showSummary) {
    const total = questions.length;
    const correctCount = questions.filter((q) => checkStates[q._id] === 'correct').length;
    const wrongCount = questions.filter((q) => checkStates[q._id] === 'incorrect').length;
    const skippedCount = total - correctCount - wrongCount;
    const percentage = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const isNumberQuiz = questions[0]?.questionType === 'number';

    return (
      <View style={styles.container}>
        <View style={styles.summaryCard}>
          <View style={styles.summaryMark} />
          <Text style={styles.summaryTitle}>
            {learnMessage(preferredLanguage, 'checkpointComplete')}
          </Text>
          <Text style={styles.summarySubtitle}>
            {learnMessage(
              preferredLanguage,
              questions[0]?.questionType === 'number'
                ? 'summaryTitleNumbers'
                : 'summaryTitleLetters',
              { range: quiz.batchLabel },
            )}
          </Text>

          <View style={styles.scorePill}>
            <Text style={styles.scorePillText}>
              {learnMessage(preferredLanguage, 'correctCount', {
                correct: correctCount,
                total,
                percent: percentage,
              })}
            </Text>
          </View>
          <Text style={styles.summarySubtitle}>
            {learnMessage(preferredLanguage, 'resultCounts', {
              correct: correctCount,
              wrong: wrongCount,
              skipped: skippedCount,
            })}
          </Text>

          <Text style={styles.summaryBody}>
            {nextItemLabel
              ? learnMessage(
                  preferredLanguage,
                  isNumberQuiz ? 'continueLearningNumber' : 'continueLearning',
                  isNumberQuiz
                    ? { number: nextItemLabel }
                    : { letter: nextItemLabel },
                )
              : learnMessage(preferredLanguage, 'finishedFinalCheckpoint')}
          </Text>

          <Pressable
            style={styles.continuePrimaryBtn}
            onPress={() => {
              stopSpeaking().catch(() => {});
              onCompleteTest();
            }}
          >
            <Text style={styles.continuePrimaryBtnText}>
              {nextItemLabel
                ? learnMessage(
                    preferredLanguage,
                    isNumberQuiz ? 'continueNumber' : 'continueLetter',
                    isNumberQuiz
                      ? { number: nextItemLabel }
                      : { letter: nextItemLabel },
                  )
                : learnMessage(preferredLanguage, 'finishModule')}
            </Text>
          </Pressable>

          <Pressable style={styles.retakeBtn} onPress={handleRetake}>
            <Text style={styles.retakeBtnText}>
              {learnMessage(preferredLanguage, 'practiceAgain')}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (!currentQ) {
    return null;
  }

  const validationPreview = validateCheckpointAnswer(currentQ, selectedOptionId);

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.headerRow}>
        {questionIndex > 0 && (
          <Pressable
            style={styles.exitBtn}
            onPress={() => handleBackQuestion().catch(() => {})}
          >
            <Image source={actionIcons.back} style={styles.controlIcon} resizeMode="contain" />
            <Text style={styles.exitBtnText}>
              {learnMessage(preferredLanguage, 'back')}
            </Text>
          </Pressable>
        )}
        <Pressable
          style={styles.exitBtn}
          onPress={() => {
            stopSpeaking().catch(() => {});
            stopListeningAnswer().catch(() => {});
            onExitTest();
          }}
        >
          <Text style={styles.exitBtnText}>
            {learnMessage(preferredLanguage, 'lesson')}
          </Text>
        </Pressable>

        <View style={styles.headerCenter}>
          <Text style={styles.quizEyebrow}>
            {learnMessage(preferredLanguage, 'quickCheckpoint')}
          </Text>
          <Text style={styles.quizTitle}>
            {learnMessage(
              preferredLanguage,
              currentQ.questionType === 'number'
                ? 'summaryTitleNumbers'
                : 'summaryTitleLetters',
              { range: quiz.batchLabel },
            )}
          </Text>
        </View>

        <View style={styles.counterBadge}>
          <Text style={styles.counterBadgeText}>
            {questionIndex + 1}/{questions.length}
          </Text>
        </View>
      </View>

      {/* Progress Bar */}
      <View style={styles.progressTrack}>
        <View
          style={[
            styles.progressFill,
            {
              width: `${((questionIndex + 1) / questions.length) * 100}%`,
            },
          ]}
        />
      </View>

      {/* Hardware Sync Status Strip */}
      <View style={styles.bleStrip}>
        <Text style={styles.bleStripText}>
          {bleStatus === 'connected'
            ? learnMessage(preferredLanguage, 'connectedPatternSent')
            : learnMessage(preferredLanguage, 'disconnectedVoiceMode')}
        </Text>
        {bleStatus === 'connected' && (
          <Pressable
            onPress={() => repeatQuestion().catch(() => {})}
            style={styles.resendChip}
          >
            <Text style={styles.resendChipText}>
              {learnMessage(preferredLanguage, 'repeat')}
            </Text>
          </Pressable>
        )}
      </View>

      {/* Question Card */}
      <View style={styles.questionCard}>
        <Text style={styles.promptTitle}>
          {learnMessage(preferredLanguage, 'identifyPattern')}
        </Text>
        <Text style={styles.promptSubtitle}>
          {learnMessage(preferredLanguage, 'questionInstruction')}
        </Text>

        <View style={styles.brailleWrap}>
          <BrailleCell
            pattern={currentQ.braillePattern}
            size={26}
            activeColor={Colors.purple}
            inactiveColor="#E5E0EE"
          />
        </View>

        {/* Shared Voice Controls */}
        <View style={styles.voiceRow}>
          <View
            style={[
              styles.voiceLangPill,
            ]}
          >
            <Text style={styles.voiceLangPillText}>{voiceLanguage}</Text>
          </View>
        </View>

        {isListeningAnswer && (
          <View style={styles.listeningBanner}>
            <ActivityIndicator size="small" color={Colors.coral} />
            <Text style={styles.listeningBannerText}>
              {learnMessage(
                preferredLanguage,
                currentQ?.questionType === 'number' ? 'listeningNumber' : 'listening',
              )}
            </Text>
          </View>
        )}

        {!!voiceAnswerFeedback && (
          <View
            style={[
              styles.voiceFeedbackBox,
              voiceAnswerSuccess
                ? styles.voiceFeedbackSuccess
                : styles.voiceFeedbackRetry,
            ]}
          >
            <Text style={styles.voiceFeedbackText}>{voiceAnswerFeedback}</Text>
          </View>
        )}

        {!!voiceError && (
          <View style={styles.voiceErrorBox}>
            <Text style={styles.voiceErrorText}>{voiceError}</Text>
            <Pressable
              onPress={() => startListeningAnswer()}
              style={styles.retryVoiceChip}
            >
              <Text style={styles.retryVoiceChipText}>
                {learnMessage(preferredLanguage, 'retryVoice')}
              </Text>
            </Pressable>
          </View>
        )}

        {/* Options Grid (shared manual tap + voice selection) */}
        <View style={styles.optionsGrid}>
          {currentQ.options.map((opt) => {
            const isSelected = selectedOptionId === opt._id;
            const showCorrectHighlight =
              checkState === 'correct' && opt._id === currentQ.correctOptionId;
            const showIncorrectHighlight =
              checkState === 'incorrect' && isSelected;

            return (
              <Pressable
                key={opt._id}
                onPress={() => handleSelectOption(opt._id)}
                disabled={checkState === 'correct'}
                style={[
                  styles.optionPill,
                  isSelected && styles.optionPillSelected,
                  showCorrectHighlight && styles.optionPillCorrect,
                  showIncorrectHighlight && styles.optionPillIncorrect,
                ]}
              >
                <View
                  style={[
                    styles.radioCircle,
                    isSelected && styles.radioCircleSelected,
                  ]}
                >
                  {isSelected && <View style={styles.radioDot} />}
                </View>
                <Text
                  style={[
                    styles.optionLabel,
                    isSelected && styles.optionLabelSelected,
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Answer Validation Feedback */}
        {checkState === 'correct' && (
          <View style={styles.resultBannerCorrect}>
            <Image source={actionIcons.correct} style={styles.feedbackIcon} resizeMode="contain" />
            <Text style={styles.resultBannerTitleCorrect}>
              {learnMessage(preferredLanguage, 'correctFeedback', {
                label: validationPreview.correctLabel,
              })}
            </Text>
            {!!currentQ.explanation && (
              <Text style={styles.resultBannerDesc}>{currentQ.explanation}</Text>
            )}
          </View>
        )}

        {checkState === 'incorrect' && (
          <View style={styles.resultBannerIncorrect}>
            <Image source={actionIcons.incorrect} style={styles.feedbackIcon} resizeMode="contain" />
            <Text style={styles.resultBannerTitleIncorrect}>
              {learnMessage(preferredLanguage, 'incorrectFeedback', {
                label: validationPreview.selectedLabel ?? '',
              })}
            </Text>
          </View>
        )}

        {/* Action Buttons */}
        <View style={styles.actionsRow}>
          {checkState === 'pending' && (
            <Pressable
              style={[
                styles.checkBtn,
                !selectedOptionId && styles.checkBtnDisabled,
              ]}
              onPress={handleCheckAnswer}
              disabled={!selectedOptionId}
            >
              <Text style={styles.checkBtnText}>
                {learnMessage(preferredLanguage, 'checkAnswer')}
              </Text>
            </Pressable>
          )}

          {checkState === 'incorrect' && (
            <>
              <Pressable style={styles.tryAgainBtn} onPress={handleTryAgain}>
                <Text style={styles.tryAgainBtnText}>
                  {learnMessage(preferredLanguage, 'tryAgain')}
                </Text>
              </Pressable>
              <Pressable
                style={styles.skipNextBtn}
                onPress={handleAdvanceQuestion}
              >
                <Image source={actionIcons.next} style={styles.controlIcon} resizeMode="contain" />
                <Text style={styles.skipNextBtnText}>
                  {learnMessage(
                    preferredLanguage,
                    isLastQuestion ? 'finishQuestion' : 'next',
                  )}
                </Text>
              </Pressable>
            </>
          )}

          {checkState === 'correct' && (
            <Pressable
              style={styles.nextQuestionBtn}
              onPress={handleAdvanceQuestion}
            >
              <Image source={actionIcons.next} style={styles.controlIcon} resizeMode="contain" />
              <Text style={styles.nextQuestionBtnText}>
                {learnMessage(
                  preferredLanguage,
                  isLastQuestion ? 'seeCheckpointResult' : 'nextQuestion',
                )}
              </Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  controlIcon: {
    width: 18,
    height: 18,
  },
  feedbackIcon: {
    width: 28,
    height: 28,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  exitBtn: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  exitBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.ink,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  quizEyebrow: {
    fontSize: 9,
    fontWeight: '800',
    color: Colors.coral,
    letterSpacing: 0.6,
  },
  quizTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.ink,
  },
  counterBadge: {
    backgroundColor: Colors.purpleLight,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  counterBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.purple,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EDE8E1',
    overflow: 'hidden',
    marginBottom: 10,
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.purple,
    borderRadius: 4,
  },
  bleStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.card,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 12,
    gap: 8,
  },
  bleStripText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: Colors.muted,
  },
  resendChip: {
    backgroundColor: Colors.purpleLight,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  resendChipText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.purple,
  },
  questionCard: {
    backgroundColor: Colors.card,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#30334A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  promptTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.ink,
    textAlign: 'center',
    marginBottom: 4,
  },
  promptSubtitle: {
    fontSize: 12,
    color: Colors.muted,
    textAlign: 'center',
    lineHeight: 17,
    marginBottom: 14,
  },
  brailleWrap: {
    backgroundColor: '#FAF8FC',
    borderRadius: 20,
    paddingVertical: 22,
    paddingHorizontal: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#ECE7F5',
    marginBottom: 16,
  },
  voiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  voiceLangPill: {
    backgroundColor: '#F3EFEA',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#E2DDD6',
  },
  voiceLangPillHindi: {
    backgroundColor: Colors.purpleLight,
    borderColor: Colors.purple,
  },
  voiceLangPillMarathi: {
    backgroundColor: Colors.coralLight,
    borderColor: Colors.coral,
  },
  voiceLangPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.ink,
  },
  voiceAnswerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.yellowLight,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: Colors.yellow,
  },
  voiceAnswerBtnListening: {
    backgroundColor: '#FFD4CC',
    borderColor: Colors.coral,
  },
  voiceAnswerIcon: {
    fontSize: 14,
  },
  voiceAnswerText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.ink,
  },
  listeningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFF4F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Colors.coralLight,
    marginBottom: 10,
  },
  listeningBannerText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: Colors.coral,
  },
  stopListenBtn: {
    backgroundColor: Colors.coral,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  stopListenBtnText: {
    color: Colors.white,
    fontSize: 11,
    fontWeight: '800',
  },
  voiceFeedbackBox: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  voiceFeedbackSuccess: {
    backgroundColor: Colors.mint,
  },
  voiceFeedbackRetry: {
    backgroundColor: Colors.yellowLight,
  },
  voiceFeedbackText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.ink,
  },
  voiceErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: Colors.dangerLight,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 10,
  },
  voiceErrorText: {
    flex: 1,
    fontSize: 11,
    color: Colors.danger,
    fontWeight: '600',
  },
  retryVoiceChip: {
    backgroundColor: Colors.danger,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  retryVoiceChipText: {
    color: Colors.white,
    fontSize: 11,
    fontWeight: '800',
  },
  optionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    marginTop: 4,
    marginBottom: 14,
  },
  optionPill: {
    width: '48.3%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FAF8F5',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  optionPillSelected: {
    backgroundColor: Colors.purpleLight,
    borderColor: Colors.purple,
  },
  optionPillCorrect: {
    backgroundColor: Colors.mint,
    borderColor: Colors.green,
  },
  optionPillIncorrect: {
    backgroundColor: Colors.dangerLight,
    borderColor: Colors.danger,
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#C5C2D1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.white,
  },
  radioCircleSelected: {
    borderColor: Colors.purple,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.purple,
  },
  optionLabel: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.ink,
  },
  optionLabelSelected: {
    color: Colors.purple,
  },
  resultBannerCorrect: {
    backgroundColor: Colors.mint,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.green,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resultBannerTitleCorrect: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.green,
  },
  resultBannerDesc: {
    fontSize: 12,
    color: Colors.ink,
    marginTop: 4,
  },
  resultBannerIncorrect: {
    backgroundColor: Colors.dangerLight,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.danger,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resultBannerTitleIncorrect: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.danger,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  checkBtn: {
    flex: 1,
    backgroundColor: Colors.purple,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  checkBtnDisabled: {
    opacity: 0.45,
  },
  checkBtnText: {
    color: Colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
  tryAgainBtn: {
    flex: 1,
    backgroundColor: Colors.yellowLight,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.yellow,
  },
  tryAgainBtnText: {
    color: Colors.ink,
    fontSize: 14,
    fontWeight: '800',
  },
  skipNextBtn: {
    flex: 1,
    backgroundColor: '#ECE7E1',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  skipNextBtnText: {
    color: Colors.ink,
    fontSize: 14,
    fontWeight: '800',
  },
  nextQuestionBtn: {
    flex: 1,
    backgroundColor: Colors.green,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  nextQuestionBtnText: {
    color: Colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
  summaryCard: {
    backgroundColor: Colors.card,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  summaryMark: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: Colors.green,
    alignSelf: 'center',
    marginBottom: 14,
  },
  summaryTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.ink,
    marginBottom: 4,
  },
  summarySubtitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.purple,
    marginBottom: 14,
  },
  scorePill: {
    backgroundColor: Colors.mint,
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 8,
    marginBottom: 14,
  },
  scorePillText: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.green,
  },
  summaryBody: {
    fontSize: 13,
    color: Colors.muted,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },
  continuePrimaryBtn: {
    width: '100%',
    backgroundColor: Colors.coral,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 10,
  },
  continuePrimaryBtnText: {
    color: Colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
  retakeBtn: {
    width: '100%',
    backgroundColor: Colors.purpleLight,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  retakeBtnText: {
    color: Colors.purple,
    fontSize: 13,
    fontWeight: '800',
  },
});
