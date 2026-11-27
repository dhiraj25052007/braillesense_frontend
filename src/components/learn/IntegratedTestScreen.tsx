import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BrailleCell } from '../BrailleCell';
import { HARDWARE_COMMANDS, type HardwareCommand } from '../../constants/ble';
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

export type IntegratedTestScreenProps = {
  quiz: CheckpointQuiz;
  nextAlphabetLabel: string | null;
  onCompleteTest: () => void;
  onExitTest: () => void;
};

type QuestionCheckState = 'pending' | 'correct' | 'incorrect';

export function IntegratedTestScreen({
  quiz,
  nextAlphabetLabel,
  onCompleteTest,
  onExitTest,
}: IntegratedTestScreenProps) {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<string, string | null>
  >({});
  const [checkStates, setCheckStates] = useState<
    Record<string, QuestionCheckState>
  >({});
  const [correctHistory, setCorrectHistory] = useState<Record<string, boolean>>(
    {},
  );
  const [showSummary, setShowSummary] = useState(false);

  const questions = quiz.questions;
  const currentQ = questions[questionIndex];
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
    handleToggleVoiceLanguage,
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
    onOptionMatched: handleOptionMatched,
    speakOnMatch: true,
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
  const sendBrailleLetterRef = useRef<
    ((character: string) => Promise<unknown>) | null
  >(null);
  const bleStatusRef = useRef<string>('disconnected');
  const currentTargetRef = useRef<string | undefined>(
    currentQ?.targetCharacter,
  );
  useEffect(() => {
    currentTargetRef.current = currentQ?.targetCharacter;
  }, [currentQ]);

  const handleHardwareCommand = useCallback((command: HardwareCommand) => {
    if (
      command === HARDWARE_COMMANDS.REPEAT &&
      bleStatusRef.current === 'connected' &&
      currentTargetRef.current &&
      sendBrailleLetterRef.current
    ) {
      sendBrailleLetterRef.current(currentTargetRef.current).catch(() => {});
    }
  }, []);

  const { status: bleStatus, sendBrailleLetter } = useBle({
    onHardwareCommand: handleHardwareCommand,
  });

  useEffect(() => {
    sendBrailleLetterRef.current = sendBrailleLetter;
    bleStatusRef.current = bleStatus;
  }, [sendBrailleLetter, bleStatus]);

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

    sendBrailleLetter(currentQ.targetCharacter).catch(() => {});
  }, [bleStatus, quiz.id, currentQ, showSummary, sendBrailleLetter]);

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
        startListeningAnswer().catch(() => {});
      }
    }, 200);

    return () => {
      clearTimeout(timer);
    };
  }, [quiz.id, currentQ, showSummary, sttAvailable, startListeningAnswer]);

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

  const handleCheckAnswer = async () => {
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
      const msg =
        voiceLanguage === 'Marathi'
          ? `बरोबर! हे अक्षर ${validation.correctLabel} आहे.`
          : voiceLanguage === 'Hindi'
            ? `सही जवाब! यह अक्षर ${validation.correctLabel} है।`
            : `Correct! That is letter ${validation.correctLabel}.`;
      await speakTestFeedback(msg, voiceLanguage);
    } else {
      setCheckStates((prev) => ({
        ...prev,
        [currentQ._id]: 'incorrect',
      }));
      const msg =
        voiceLanguage === 'Marathi'
          ? 'हे उत्तर बरोबर नाही. कृपया पुन्हा प्रयत्न करा.'
          : voiceLanguage === 'Hindi'
            ? 'यह सही नहीं है। कृपया फिर से कोशिश करें।'
            : 'Not quite. Please try again!';
      await speakTestFeedback(msg, voiceLanguage);
    }
  };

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

  const handleAdvanceQuestion = async () => {
    await stopListeningAnswer().catch(() => {});
    clearVoiceFeedback();

    if (!isLastQuestion) {
      setQuestionIndex((prev) => prev + 1);
      return;
    }

    const total = questions.length;
    const correctCount = questions.filter((q) => correctHistory[q._id]).length;
    const percentage = total > 0 ? Math.round((correctCount / total) * 100) : 0;

    setShowSummary(true);
    speakTestResult(
      correctCount,
      total,
      correctCount,
      total,
      percentage,
      voiceLanguage,
    ).catch(() => {});
  };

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

  if (showSummary) {
    const total = questions.length;
    const correctCount = questions.filter((q) => correctHistory[q._id]).length;
    const percentage = total > 0 ? Math.round((correctCount / total) * 100) : 0;

    return (
      <View style={styles.container}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryEmoji}>
            {percentage >= 80 ? '🎉' : percentage >= 60 ? '🌟' : '💪'}
          </Text>
          <Text style={styles.summaryTitle}>Checkpoint Complete!</Text>
          <Text style={styles.summarySubtitle}>{quiz.title}</Text>

          <View style={styles.scorePill}>
            <Text style={styles.scorePillText}>
              {correctCount} / {total} Correct ({percentage}%)
            </Text>
          </View>

          <Text style={styles.summaryBody}>
            {nextAlphabetLabel
              ? `Great job! Ready to continue learning with letter ${nextAlphabetLabel}.`
              : 'Wonderful! You finished the final alphabet checkpoint.'}
          </Text>

          <Pressable
            style={styles.continuePrimaryBtn}
            onPress={() => {
              stopSpeaking().catch(() => {});
              onCompleteTest();
            }}
          >
            <Text style={styles.continuePrimaryBtnText}>
              {nextAlphabetLabel
                ? `Continue to Letter ${nextAlphabetLabel} →`
                : 'Finish Alphabets ✓'}
            </Text>
          </Pressable>

          <Pressable style={styles.retakeBtn} onPress={handleRetake}>
            <Text style={styles.retakeBtnText}>🔁 Practice This Check Again</Text>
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
        <Pressable
          style={styles.exitBtn}
          onPress={() => {
            stopSpeaking().catch(() => {});
            stopListeningAnswer().catch(() => {});
            onExitTest();
          }}
        >
          <Text style={styles.exitBtnText}>← Lesson</Text>
        </Pressable>

        <View style={styles.headerCenter}>
          <Text style={styles.quizEyebrow}>QUICK CHECKPOINT</Text>
          <Text style={styles.quizTitle}>{quiz.title}</Text>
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
            ? '🟢 Pattern sent to ESP32_Braille'
            : '⚪ Hardware not connected — visual & voice mode active'}
        </Text>
        {bleStatus === 'connected' && (
          <Pressable
            onPress={() => {
              sendBrailleLetter(currentQ.targetCharacter).catch(() => {});
            }}
            style={styles.resendChip}
          >
            <Text style={styles.resendChipText}>Resend</Text>
          </Pressable>
        )}
      </View>

      {/* Question Card */}
      <View style={styles.questionCard}>
        <Text style={styles.promptTitle}>{currentQ.prompt}</Text>
        <Text style={styles.promptSubtitle}>
          Feel the Braille dots or inspect the pattern below, then speak or tap
          your answer.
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
          <Pressable
            style={[
              styles.voiceLangPill,
              voiceLanguage === 'Hindi' && styles.voiceLangPillHindi,
              voiceLanguage === 'Marathi' && styles.voiceLangPillMarathi,
            ]}
            onPress={handleToggleVoiceLanguage}
            disabled={isListeningAnswer}
          >
            <Text style={styles.voiceLangPillText}>🗣️ {voiceLanguage}</Text>
          </Pressable>

          <Pressable
            style={[
              styles.voiceAnswerBtn,
              isListeningAnswer && styles.voiceAnswerBtnListening,
            ]}
            onPress={() => {
              if (isListeningAnswer) {
                stopListeningAnswer();
              } else {
                startListeningAnswer();
              }
            }}
          >
            <Text style={styles.voiceAnswerIcon}>
              {isListeningAnswer ? '🔴' : '🎙️'}
            </Text>
            <Text style={styles.voiceAnswerText}>
              {isListeningAnswer ? 'Listening...' : 'Answer by Voice'}
            </Text>
          </Pressable>
        </View>

        {isListeningAnswer && (
          <View style={styles.listeningBanner}>
            <ActivityIndicator size="small" color={Colors.coral} />
            <Text style={styles.listeningBannerText}>
              {voiceLanguage === 'Marathi'
                ? `ऐकत आहे... अक्षराचे नाव बोला`
                : voiceLanguage === 'Hindi'
                  ? `सुन रहे हैं... अक्षर का नाम बोलें`
                  : `Listening... Speak the letter name`}
            </Text>
            <Pressable
              onPress={stopListeningAnswer}
              style={styles.stopListenBtn}
            >
              <Text style={styles.stopListenBtnText}>Stop</Text>
            </Pressable>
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
              <Text style={styles.retryVoiceChipText}>Retry Voice</Text>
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
            <Text style={styles.resultBannerTitleCorrect}>
              ✓ Correct! That is letter {validationPreview.correctLabel}.
            </Text>
            {!!currentQ.explanation && (
              <Text style={styles.resultBannerDesc}>{currentQ.explanation}</Text>
            )}
          </View>
        )}

        {checkState === 'incorrect' && (
          <View style={styles.resultBannerIncorrect}>
            <Text style={styles.resultBannerTitleIncorrect}>
              ✗ Incorrect — you selected "{validationPreview.selectedLabel}".
              Try again!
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
              <Text style={styles.checkBtnText}>Check Answer ✓</Text>
            </Pressable>
          )}

          {checkState === 'incorrect' && (
            <>
              <Pressable style={styles.tryAgainBtn} onPress={handleTryAgain}>
                <Text style={styles.tryAgainBtnText}>Try Again</Text>
              </Pressable>
              <Pressable
                style={styles.skipNextBtn}
                onPress={handleAdvanceQuestion}
              >
                <Text style={styles.skipNextBtnText}>
                  {isLastQuestion ? 'Finish →' : 'Next →'}
                </Text>
              </Pressable>
            </>
          )}

          {checkState === 'correct' && (
            <Pressable
              style={styles.nextQuestionBtn}
              onPress={handleAdvanceQuestion}
            >
              <Text style={styles.nextQuestionBtnText}>
                {isLastQuestion ? 'See Checkpoint Result →' : 'Next Question →'}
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
  summaryEmoji: {
    fontSize: 48,
    marginBottom: 8,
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
