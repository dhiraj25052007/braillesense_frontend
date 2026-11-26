import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  generatePersonalizedPractice,
  getMyTestAttempts,
  getPersonalizedPracticeStatus,
  getPublishedTestById,
  getPublishedTests,
  submitTest,
} from '../../api';
import { BrailleCell } from '../../components/BrailleCell';
import { SectionTitle } from '../../components/SectionTitle';
import { Colors } from '../../constants/theme';
import { useStt } from '../../hooks/useStt';
import {
  getSavedVoiceLanguage,
  matchSpokenAnswerToOption,
  saveVoiceLanguage,
  speak,
  speakTestFeedback,
  speakTestResult,
  stopSpeaking,
  VoiceLanguage,
} from '../../services/voiceService';
import type {
  Lesson,
  PersonalizedPracticeStatus,
  SubmitTestAnswer,
  SubmitTestResponse,
  TestAttemptHistoryItem,
  TestItem,
  TestQuestion,
  UserTab,
} from '../../types';

export type PracticeScreenProps = {
  lessons?: Lesson[];
  completedItems?: string[];
  onNavigateTab?: (tab: UserTab) => void;
};

type ScreenView = 'list' | 'taking' | 'result' | 'history';

export function PracticeScreen({
  lessons,
  completedItems,
  onNavigateTab,
}: PracticeScreenProps) {
  const [view, setView] = useState<ScreenView>('list');

  // Published tests list state
  const [tests, setTests] = useState<TestItem[]>([]);
  const [loadingTests, setLoadingTests] = useState(true);
  const [testsError, setTestsError] = useState('');

  // Active test taking state
  const [activeTest, setActiveTest] = useState<TestItem | null>(null);
  const [loadingActiveTest, setLoadingActiveTest] = useState(false);
  const [activeTestError, setActiveTestError] = useState('');
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);

  // SHARED selected answers state (updated by both manual tap and voice recognition)
  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<string, string | null>
  >({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Voice Answer State
  const [voiceAnswerFeedback, setVoiceAnswerFeedback] = useState<string>('');
  const [voiceAnswerSuccess, setVoiceAnswerSuccess] = useState<boolean>(true);

  // Submission result & review state
  const [submissionResponse, setSubmissionResponse] =
    useState<SubmitTestResponse | null>(null);

  // Attempt history state
  const [attempts, setAttempts] = useState<TestAttemptHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState('');

  // Personalized Practice state
  const [personalizedStatus, setPersonalizedStatus] =
    useState<PersonalizedPracticeStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(true);
  const [generatingCategory, setGeneratingCategory] = useState<
    'Letters' | 'Numbers' | 'Combined' | null
  >(null);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopSpeaking().catch(() => {});
    };
  }, []);

  // Fetch published tests
  const fetchTests = useCallback(async () => {
    setLoadingTests(true);
    setTestsError('');
    try {
      const res = await getPublishedTests();
      setTests(res.tests ?? []);
    } catch (err) {
      setTestsError(
        err instanceof Error
          ? err.message
          : 'Could not connect to load published tests.',
      );
    } finally {
      setLoadingTests(false);
    }
  }, []);

  // Fetch personalized practice eligibility status
  const fetchPersonalizedStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const status = await getPersonalizedPracticeStatus();
      setPersonalizedStatus(status);
    } catch (err) {
      console.warn('Could not load personalized practice status:', err);
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    fetchTests();
    fetchPersonalizedStatus();
  }, [fetchTests, fetchPersonalizedStatus, completedItems]);

  // Fetch attempt history
  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true);
    setHistoryError('');
    try {
      const res = await getMyTestAttempts();
      setAttempts(res.attempts ?? []);
    } catch (err) {
      setHistoryError(
        err instanceof Error
          ? err.message
          : 'Could not load your test history.',
      );
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  // Open test for taking
  const handleStartTest = async (testId: string) => {
    setLoadingActiveTest(true);
    setActiveTestError('');
    setCurrentQuestionIndex(0);
    setSelectedAnswers({});
    setSubmitError('');
    setSubmissionResponse(null);
    setVoiceAnswerFeedback('');
    stopSpeaking().catch(() => {});
    setView('taking');

    try {
      const res = await getPublishedTestById(testId);
      if (!res.test || !res.test.questions || res.test.questions.length === 0) {
        throw new Error('This test has no questions available.');
      }
      setActiveTest(res.test);
    } catch (err) {
      setActiveTestError(
        err instanceof Error
          ? err.message
          : 'Could not load the selected test.',
      );
    } finally {
      setLoadingActiveTest(false);
    }
  };

  // Generate & start a personalized practice quiz
  const handleStartPersonalizedTest = async (
    category: 'Letters' | 'Numbers' | 'Combined',
  ) => {
    setGeneratingCategory(category);
    setActiveTestError('');
    setCurrentQuestionIndex(0);
    setSelectedAnswers({});
    setSubmitError('');
    setSubmissionResponse(null);
    setVoiceAnswerFeedback('');
    stopSpeaking().catch(() => {});

    try {
      const res = await generatePersonalizedPractice(category);

      if (!res.eligible) {
        Alert.alert(
          'Practice Quiz Locked',
          res.message ||
            `Please complete at least 2 ${category.toLowerCase()} in the Learn module to unlock this personalized quiz.`,
        );
        return;
      }

      if (!res.test || !res.test.questions || res.test.questions.length === 0) {
        Alert.alert(
          'Quiz Error',
          'Could not generate questions from your completed items.',
        );
        return;
      }

      setActiveTest(res.test);
      setView('taking');
    } catch (err) {
      Alert.alert(
        'Quiz Generation Failed',
        err instanceof Error
          ? err.message
          : 'Could not connect to generate your personalized quiz.',
      );
    } finally {
      setGeneratingCategory(null);
    }
  };

  // 1. Manual Option Selection (updates shared selectedAnswers)
  const handleSelectOption = (questionId: string, optionId: string) => {
    setSelectedAnswers((prev) => ({
      ...prev,
      [questionId]: prev[questionId] === optionId ? null : optionId,
    }));
    setVoiceAnswerFeedback('');
  };

  // Voice language preference state ('English' | 'Hindi' | 'Marathi') - strictly for voice features
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>('English');

  useEffect(() => {
    getSavedVoiceLanguage().then((saved) => {
      if (saved) setVoiceLanguage(saved);
    });
  }, []);

  const handleToggleVoiceLanguage = useCallback(async () => {
    const nextLang: VoiceLanguage =
      voiceLanguage === 'English'
        ? 'Hindi'
        : voiceLanguage === 'Hindi'
        ? 'Marathi'
        : 'English';
    setVoiceLanguage(nextLang);
    await saveVoiceLanguage(nextLang);
  }, [voiceLanguage]);

  // 2. Voice Answer Recognition handler (updates shared selectedAnswers)
  const handleSpokenSpeechResult = useCallback(
    async (spokenRaw: string) => {
      if (!activeTest || !activeTest.questions) return;
      const currentQ = activeTest.questions[currentQuestionIndex];
      if (!currentQ) return;

      const match = matchSpokenAnswerToOption(spokenRaw, currentQ.options);

      if (match) {
        // Automatically select the option in the shared state
        setSelectedAnswers((prev) => ({
          ...prev,
          [currentQ._id]: match.optionId,
        }));
        setVoiceAnswerSuccess(true);
        setVoiceAnswerFeedback(
          voiceLanguage === 'Marathi'
            ? `ऐकले: "${spokenRaw}". निवडलेला पर्याय: "${match.matchedLabel}".`
            : voiceLanguage === 'Hindi'
            ? `सुना गया: "${spokenRaw}"। चुना गया विकल्प: "${match.matchedLabel}"।`
            : `I heard "${spokenRaw}". Selected option: "${match.matchedLabel}".`,
        );

        // Child-friendly spoken feedback in selected voice language
        const spokenMsg =
          voiceLanguage === 'Marathi'
            ? `मी ऐकले ${match.matchedLabel}. तुमचे उत्तर निवडले आहे.`
            : voiceLanguage === 'Hindi'
            ? `मैंने सुना ${match.matchedLabel}। आपका उत्तर चुन लिया गया है।`
            : `I heard ${match.matchedLabel}. Your answer has been selected.`;
        await speakTestFeedback(spokenMsg, voiceLanguage);
      } else {
        // Not matched or unclear: ask child to repeat
        setVoiceAnswerSuccess(false);
        setVoiceAnswerFeedback(
          voiceLanguage === 'Marathi'
            ? `ऐकले: "${spokenRaw}", पण पर्याय जुळला नाही. कृपया पुन्हा बोला.`
            : voiceLanguage === 'Hindi'
            ? `सुना गया: "${spokenRaw}", लेकिन कोई विकल्प मेल नहीं खाया। कृपया दोबारा बोलें।`
            : `Heard "${spokenRaw}", but it did not match an option. Please repeat.`,
        );

        const repeatMsg =
          voiceLanguage === 'Marathi'
            ? 'कृपया तुमचे उत्तर पुन्हा सांगा.'
            : voiceLanguage === 'Hindi'
            ? 'कृपया अपना उत्तर दोहराएं।'
            : 'Please repeat your answer.';
        await speakTestFeedback(repeatMsg, voiceLanguage);
      }
    },
    [activeTest, currentQuestionIndex, voiceLanguage],
  );

  const {
    listening: isListeningAnswer,
    startListening: startListeningAnswer,
    stopListening: stopListeningAnswer,
    sttError: voiceError,
    available: sttAvailable,
  } = useStt({
    language: voiceLanguage,
    onResult: (text) => handleSpokenSpeechResult(text),
  });

  // Submit test
  const executeSubmission = async () => {
    if (!activeTest || !activeTest.questions) return;
    setSubmitting(true);
    setSubmitError('');
    stopSpeaking().catch(() => {});
    stopListeningAnswer().catch(() => {});

    try {
      const payload: SubmitTestAnswer[] = activeTest.questions.map((q) => ({
        questionId: q._id,
        selectedOption: selectedAnswers[q._id] ?? null,
      }));

      const res = await submitTest(activeTest._id, payload);
      setSubmissionResponse(res);
      setView('result');

      // Speak test score, percentage, correct count, encouraging feedback
      if (res.result) {
        speakTestResult(
          res.result.score,
          res.result.totalMarks,
          res.result.correctAnswers,
          res.result.totalQuestions,
          res.result.percentage,
          voiceLanguage,
        ).catch(() => {});
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Failed to submit test.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitPress = () => {
    if (!activeTest || !activeTest.questions) return;

    // Check if any questions are unanswered
    const unansweredCount = activeTest.questions.filter(
      (q) => !selectedAnswers[q._id],
    ).length;

    if (unansweredCount > 0) {
      Alert.alert(
        'Incomplete Test',
        `You have ${unansweredCount} unanswered question${
          unansweredCount > 1 ? 's' : ''
        }. Do you want to submit anyway?`,
        [
          { text: 'Review Questions', style: 'cancel' },
          { text: 'Submit Anyway', onPress: executeSubmission },
        ],
      );
    } else {
      executeSubmission();
    }
  };

  // Question Review Speak Helper
  const handleSpeakReviewItem = async (
    item: {
      questionId: string;
      isCorrect: boolean;
      correctAnswer: string;
      explanation?: string;
    },
    index: number,
  ) => {
    const isHindi = voiceLanguage === 'Hindi';
    let text = isHindi
      ? `सवाल नंबर ${index + 1}: ${
          item.isCorrect
            ? 'आपका उत्तर सही है!'
            : `आपका उत्तर गलत है। सही उत्तर है ${item.correctAnswer}।`
        } ${item.explanation ? item.explanation : ''}`
      : `Question ${index + 1}: ${
          item.isCorrect
            ? 'Your answer is correct!'
            : `Your answer is incorrect. The correct answer is ${item.correctAnswer}.`
        } ${item.explanation ? item.explanation : ''}`;

    await speak(text, isHindi ? 'hi-IN' : 'en-US');
  };

  // ==========================================
  // VIEW: TAKING TEST
  // ==========================================
  if (view === 'taking') {
    if (loadingActiveTest) {
      return (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.purple} />
          <Text style={styles.loadingMessage}>Loading your quiz questions...</Text>
        </View>
      );
    }

    if (activeTestError || !activeTest || !activeTest.questions) {
      return (
        <View style={styles.stateCard}>
          <Text style={styles.stateIcon}>⚠️</Text>
          <Text style={styles.stateTitle}>Could Not Start Quiz</Text>
          <Text style={styles.stateDesc}>{activeTestError || 'Test unavailable'}</Text>
          <Pressable
            style={styles.actionBtnPrimary}
            onPress={() => setView('list')}
          >
            <Text style={styles.actionBtnText}>← Back to Test List</Text>
          </Pressable>
        </View>
      );
    }

    const questions: TestQuestion[] = activeTest.questions;
    const currentQ = questions[currentQuestionIndex];
    const isLastQuestion = currentQuestionIndex === questions.length - 1;
    const currentSelectedOptionId = selectedAnswers[currentQ._id] ?? null;
    const currentSelectedOption = currentQ.options.find(
      (o) => o._id === currentSelectedOptionId,
    );

    return (
      <View style={styles.screenWrapper}>
        {/* Top Header with Exit */}
        <View style={styles.quizHeaderRow}>
          <Pressable
            style={styles.backButton}
            onPress={() => {
              stopSpeaking().catch(() => {});
              stopListeningAnswer().catch(() => {});
              Alert.alert(
                'Exit Quiz?',
                'Your current answers will not be saved.',
                [
                  { text: 'Keep Playing', style: 'cancel' },
                  { text: 'Exit', style: 'destructive', onPress: () => setView('list') },
                ],
              );
            }}
          >
            <Text style={styles.backButtonText}>✕ Exit</Text>
          </Pressable>

          <View style={styles.progressCounterWrap}>
            <Text style={styles.progressCounterText}>
              Question {currentQuestionIndex + 1} of {questions.length}
            </Text>
          </View>

          <View style={styles.pointsBadge}>
            <Text style={styles.pointsBadgeText}>⭐ {currentQ.marks} pt</Text>
          </View>
        </View>

        {/* Progress Bar */}
        <View style={styles.progressBarTrack}>
          <View
            style={[
              styles.progressBarFill,
              {
                width: `${((currentQuestionIndex + 1) / questions.length) * 100}%`,
              },
            ]}
          />
        </View>

        {/* Active Question Card */}
        <View style={styles.questionCard}>
          <Text style={styles.questionPrompt}>
            {currentQ.prompt || 'Which character does this Braille pattern represent?'}
          </Text>

          {/* Braille Pattern Display */}
          <View style={styles.brailleDisplayArea}>
            <BrailleCell
              pattern={currentQ.braillePattern}
              size={24}
              activeColor={Colors.purple}
            />
          </View>

          {/* Dual Input Instructions & Voice Controls */}
          <View style={styles.answerMethodHeader}>
            <Text style={styles.chooseLabel}>Choose the correct answer:</Text>
            <View style={styles.voiceControlsGroup}>
              {/* Voice Language Toggle Pill */}
              <Pressable
                style={[
                  styles.quizVoiceLangPill,
                  voiceLanguage === 'Hindi' && styles.quizVoiceLangPillHindi,
                  voiceLanguage === 'Marathi' && styles.quizVoiceLangPillMarathi,
                ]}
                onPress={handleToggleVoiceLanguage}
                disabled={isListeningAnswer || submitting}
              >
                <Text style={styles.quizVoiceLangPillText}>
                  🗣️ {voiceLanguage}
                </Text>
              </Pressable>

              {/* Get Answer / Answer by Voice Button */}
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
                disabled={submitting}
              >
                <Text style={styles.voiceAnswerBtnIcon}>
                  {isListeningAnswer ? '🔴' : '🎙️'}
                </Text>
                <Text style={styles.voiceAnswerBtnText}>
                  {isListeningAnswer ? 'Listening...' : 'Answer by Voice'}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Listening Indicator and Instructions */}
          {isListeningAnswer && (
            <View style={styles.listeningActiveBanner}>
              <ActivityIndicator size="small" color={Colors.coral} />
              <Text style={styles.listeningActiveText}>
                {voiceLanguage === 'Marathi'
                  ? `ऐकत आहे... म्हणा "${currentQ.options[0]?.label || 'A'}" किंवा "पर्याय ${currentQ.options[0]?.label || 'A'}"`
                  : voiceLanguage === 'Hindi'
                  ? `सुन रहे हैं... बोलें "${currentQ.options[0]?.label || 'A'}" या "उत्तर ${currentQ.options[0]?.label || 'A'}"`
                  : `Listening... Say "${currentQ.options[0]?.label || 'A'}" or "Option ${currentQ.options[0]?.label || 'A'}"`}
              </Text>
              <Pressable
                style={styles.stopListeningBtn}
                onPress={stopListeningAnswer}
              >
                <Text style={styles.stopListeningBtnText}>Stop</Text>
              </Pressable>
            </View>
          )}

          {/* Voice Answer Result Feedback */}
          {!!voiceAnswerFeedback && (
            <View
              style={[
                styles.voiceFeedbackCard,
                voiceAnswerSuccess
                  ? styles.voiceFeedbackSuccess
                  : styles.voiceFeedbackRetry,
              ]}
            >
              <Text style={styles.voiceFeedbackIcon}>
                {voiceAnswerSuccess ? '✓' : '⚠️'}
              </Text>
              <Text style={styles.voiceFeedbackText}>
                {voiceAnswerFeedback}
              </Text>
            </View>
          )}

          {/* Voice error if any */}
          {!!voiceError && (
            <Text style={styles.voiceErrorText}>{voiceError}</Text>
          )}

          {/* Options Grid (Manual Tap Selection - updates same shared answer state) */}
          <View style={styles.optionsContainer}>
            {currentQ.options.map((option) => {
              const isSelected = currentSelectedOptionId === option._id;
              return (
                <Pressable
                  key={option._id}
                  style={[
                    styles.quizOptionPill,
                    isSelected && styles.quizOptionPillSelected,
                  ]}
                  onPress={() => handleSelectOption(currentQ._id, option._id)}
                  disabled={submitting}
                >
                  <View
                    style={[
                      styles.optionRadioCircle,
                      isSelected && styles.optionRadioCircleSelected,
                    ]}
                  >
                    {isSelected && <View style={styles.optionRadioDot} />}
                  </View>
                  <Text
                    style={[
                      styles.optionLabelText,
                      isSelected && styles.optionLabelTextSelected,
                    ]}
                  >
                    {option.label}
                  </Text>
                  {isSelected && (
                    <Text style={styles.selectedStatusLabel}>Selected</Text>
                  )}
                </Pressable>
              );
            })}
          </View>

          {/* Selected Answer confirmation notice */}
          {currentSelectedOption && (
            <View style={styles.selectionConfirmedNotice}>
              <Text style={styles.selectionConfirmedText}>
                Selected: <Text style={styles.selectionConfirmedBold}>{currentSelectedOption.label}</Text> (You can change this by tapping another option or by voice)
              </Text>
            </View>
          )}
        </View>

        {/* Submit Error Banner */}
        {!!submitError && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{submitError}</Text>
          </View>
        )}

        {/* Bottom Navigation Buttons */}
        <View style={styles.navigationControlsRow}>
          <Pressable
            style={[
              styles.navStepBtn,
              currentQuestionIndex === 0 && styles.navStepBtnDisabled,
            ]}
            onPress={() => {
              setVoiceAnswerFeedback('');
              stopListeningAnswer().catch(() => {});
              setCurrentQuestionIndex((prev) => Math.max(0, prev - 1));
            }}
            disabled={currentQuestionIndex === 0 || submitting}
          >
            <Text style={styles.navStepBtnText}>← Previous</Text>
          </Pressable>

          {!isLastQuestion ? (
            <Pressable
              style={styles.navStepBtnPrimary}
              onPress={() => {
                setVoiceAnswerFeedback('');
                stopListeningAnswer().catch(() => {});
                setCurrentQuestionIndex((prev) =>
                  Math.min(questions.length - 1, prev + 1),
                );
              }}
            >
              <Text style={styles.navStepBtnPrimaryText}>Next →</Text>
            </Pressable>
          ) : (
            <Pressable
              style={[
                styles.submitQuizBtn,
                submitting && styles.submitQuizBtnDisabled,
              ]}
              onPress={handleSubmitPress}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.submitQuizBtnText}>Submit Quiz ✓</Text>
              )}
            </Pressable>
          )}
        </View>
      </View>
    );
  }

  // ==========================================
  // VIEW: SUBMISSION RESULT & ANSWER REVIEW
  // ==========================================
  if (view === 'result' && submissionResponse) {
    const { result, review } = submissionResponse;
    const isPassed = result.percentage >= 60;

    return (
      <View style={styles.screenWrapper}>
        <View style={styles.resultHeroCard}>
          <Text style={styles.resultHeroEmoji}>
            {result.percentage >= 80 ? '🎉' : isPassed ? '🌟' : '💪'}
          </Text>
          <Text style={styles.resultHeroTitle}>
            {result.percentage >= 80
              ? 'Outstanding Work!'
              : isPassed
              ? 'Great Effort!'
              : 'Keep Practicing!'}
          </Text>
          <Text style={styles.resultHeroSubtitle}>
            Your quiz has been graded by the server.
          </Text>

          {/* Voice Result Playback Button */}
          <Pressable
            style={styles.hearResultsVoiceBtn}
            onPress={() =>
              speakTestResult(
                result.score,
                result.totalMarks,
                result.correctAnswers,
                result.totalQuestions,
                result.percentage,
                voiceLanguage,
              )
            }
          >
            <Text style={styles.hearResultsVoiceBtnText}>
              🔊 Hear Spoken Results & Feedback
            </Text>
          </Pressable>

          {/* Score Circle & Stats */}
          <View style={styles.scoreRow}>
            <View style={styles.scoreBox}>
              <Text style={styles.scoreValue}>
                {result.score} / {result.totalMarks}
              </Text>
              <Text style={styles.scoreLabel}>Final Score</Text>
            </View>

            <View style={styles.scoreBox}>
              <Text style={styles.scoreValue}>{result.percentage}%</Text>
              <Text style={styles.scoreLabel}>Percentage</Text>
            </View>

            <View style={styles.scoreBox}>
              <Text style={styles.scoreValue}>
                {result.correctAnswers} / {result.totalQuestions}
              </Text>
              <Text style={styles.scoreLabel}>Correct</Text>
            </View>
          </View>
        </View>

        {/* Detailed Question Review */}
        <SectionTitle title="Official Question Review" />
        <Text style={styles.reviewInstructionText}>
          Review your answers against the verified curriculum. Tap 🔊 to hear each explanation.
        </Text>

        <View style={styles.reviewList}>
          {review.map((item, idx) => {
            // Find question from activeTest
            const q = activeTest?.questions?.find(
              (ques) => ques._id === item.questionId,
            );

            return (
              <View
                key={item.questionId}
                style={[
                  styles.reviewItemCard,
                  item.isCorrect
                    ? styles.reviewItemCardCorrect
                    : styles.reviewItemCardIncorrect,
                ]}
              >
                <View style={styles.reviewItemTopRow}>
                  <View style={styles.reviewStatusBadge}>
                    <Text
                      style={[
                        styles.reviewStatusBadgeText,
                        item.isCorrect
                          ? styles.statusCorrectText
                          : styles.statusIncorrectText,
                      ]}
                    >
                      {item.isCorrect ? '✓ Correct' : '✗ Incorrect'}
                    </Text>
                  </View>

                  <View style={styles.reviewRightHeader}>
                    <Pressable
                      style={styles.reviewSpeakBtn}
                      onPress={() => handleSpeakReviewItem(item, idx)}
                    >
                      <Text style={styles.reviewSpeakBtnText}>🔊 Speak</Text>
                    </Pressable>
                    <Text style={styles.reviewMarksText}>
                      {item.marksAwarded} / {q?.marks ?? 1} pt
                    </Text>
                  </View>
                </View>

                <Text style={styles.reviewPromptText}>
                  {idx + 1}. {q?.prompt || 'Which character does this pattern represent?'}
                </Text>

                {q?.braillePattern && (
                  <View style={styles.reviewBrailleWrap}>
                    <BrailleCell
                      pattern={q.braillePattern}
                      size={16}
                      activeColor={Colors.purple}
                    />
                  </View>
                )}

                <View style={styles.answerComparisonRow}>
                  <View style={styles.answerCol}>
                    <Text style={styles.answerColHeading}>Your Answer:</Text>
                    <Text
                      style={[
                        styles.answerColValue,
                        item.isCorrect
                          ? styles.answerColValueCorrect
                          : styles.answerColValueIncorrect,
                      ]}
                    >
                      {q?.options?.find((o) => o._id === item.selectedOption)?.label ||
                        '(Unanswered)'}
                    </Text>
                  </View>

                  {!item.isCorrect && (
                    <View style={styles.answerCol}>
                      <Text style={styles.answerColHeading}>Correct Answer:</Text>
                      <Text style={styles.answerColValueCorrect}>
                        {item.correctAnswer}
                      </Text>
                    </View>
                  )}
                </View>

                {item.explanation ? (
                  <View style={styles.explanationBox}>
                    <Text style={styles.explanationLabel}>💡 Explanation:</Text>
                    <Text style={styles.explanationText}>{item.explanation}</Text>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>

        {/* Action Buttons */}
        <View style={styles.resultActionsRow}>
          <Pressable
            style={styles.actionBtnPrimary}
            onPress={() => {
              stopSpeaking().catch(() => {});
              setView('list');
              fetchTests();
            }}
          >
            <Text style={styles.actionBtnText}>← Available Tests</Text>
          </Pressable>

          <Pressable
            style={styles.actionBtnSecondary}
            onPress={() => {
              stopSpeaking().catch(() => {});
              setView('history');
              fetchHistory();
            }}
          >
            <Text style={styles.actionBtnSecondaryText}>View All Attempts 📜</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // ==========================================
  // VIEW: ATTEMPT HISTORY
  // ==========================================
  if (view === 'history') {
    return (
      <View style={styles.screenWrapper}>
        <View style={styles.historyHeaderRow}>
          <Pressable
            style={styles.backButton}
            onPress={() => setView('list')}
          >
            <Text style={styles.backButtonText}>← Tests</Text>
          </Pressable>
          <Text style={styles.pageTitleSmall}>My Attempt History</Text>
          <Pressable style={styles.refreshIconBtn} onPress={fetchHistory}>
            <Text style={styles.refreshIconText}>🔄</Text>
          </Pressable>
        </View>

        {loadingHistory ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={Colors.purple} />
            <Text style={styles.loadingMessage}>Loading attempt history...</Text>
          </View>
        ) : historyError ? (
          <View style={styles.stateCard}>
            <Text style={styles.stateIcon}>⚠️</Text>
            <Text style={styles.stateTitle}>Could Not Load History</Text>
            <Text style={styles.stateDesc}>{historyError}</Text>
            <Pressable style={styles.actionBtnPrimary} onPress={fetchHistory}>
              <Text style={styles.actionBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : attempts.length === 0 ? (
          <View style={styles.stateCard}>
            <Text style={styles.stateIcon}>📜</Text>
            <Text style={styles.stateTitle}>No Attempts Yet</Text>
            <Text style={styles.stateSubtitle}>
              You have not submitted any tests yet. Take a quiz from the test list
              to record your first score!
            </Text>
            <Pressable
              style={styles.actionBtnPrimary}
              onPress={() => setView('list')}
            >
              <Text style={styles.actionBtnText}>Explore Tests →</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.historyList}>
            {attempts.map((att) => {
              const formattedDate = att.completedAt
                ? new Date(att.completedAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : 'Completed';

              return (
                <View key={att._id} style={styles.historyCard}>
                  <View style={styles.historyTopRow}>
                    <Text style={styles.historyTestTitle} numberOfLines={2}>
                      {att.test?.title || 'Braille Quiz'}
                    </Text>
                    <View
                      style={[
                        styles.historyScoreBadge,
                        att.percentage >= 60
                          ? styles.badgePass
                          : styles.badgeNeedsWork,
                      ]}
                    >
                      <Text style={styles.historyScoreBadgeText}>
                        {att.percentage}%
                      </Text>
                    </View>
                  </View>

                  <View style={styles.historyTagsRow}>
                    {att.test?.category && (
                      <View style={styles.tag}>
                        <Text style={styles.tagText}>{att.test.category}</Text>
                      </View>
                    )}
                    {att.test?.difficulty && (
                      <View style={styles.tag}>
                        <Text style={styles.tagText}>{att.test.difficulty}</Text>
                      </View>
                    )}
                    {att.test?.language && (
                      <View style={styles.tag}>
                        <Text style={styles.tagText}>{att.test.language}</Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.historyFooterRow}>
                    <Text style={styles.historyStatsText}>
                      Score: {att.score}/{att.totalMarks} ({att.correctAnswers}/
                      {att.totalQuestions} correct)
                    </Text>
                    <Text style={styles.historyDateText}>{formattedDate}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
    );
  }

  // ==========================================
  // VIEW: PUBLISHED TESTS LIST (DEFAULT)
  // ==========================================
  return (
    <View style={styles.screenWrapper}>
      <Text style={styles.pageEyebrow}>PLAY • LEARN • TEST</Text>
      <Text style={styles.pageTitle}>Practice & Quizzes 🎯</Text>
      <Text style={styles.pageDescription}>
        Take interactive quizzes to test your Braille touch memory and get graded
        results from your teacher.
      </Text>

      {/* Mode Switcher */}
      <View style={styles.modeTabsRow}>
        <View style={styles.activeTabIndicator}>
          <Text style={styles.activeTabText}>Available Tests ({tests.length})</Text>
        </View>

        <Pressable
          style={styles.inactiveTabBtn}
          onPress={() => {
            setView('history');
            fetchHistory();
          }}
        >
          <Text style={styles.inactiveTabText}>📜 My Attempt History</Text>
        </Pressable>
      </View>

      {/* Personalized Practice Quizzes Section */}
      <View style={styles.personalizedSection}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionHeading}>Personalized Practice 🎯</Text>
          <Pressable
            style={styles.refreshIconBtn}
            onPress={fetchPersonalizedStatus}
            accessibilityLabel="Refresh personalized practice status"
          >
            <Text style={styles.refreshIconText}>🔄</Text>
          </Pressable>
        </View>
        <Text style={styles.sectionSubtitle}>
          Practice quizzes generated dynamically based on the alphabets and numbers you have completed in Learn!
        </Text>

        {loadingStatus ? (
          <View style={styles.statusLoadingWrap}>
            <ActivityIndicator size="small" color={Colors.purple} />
            <Text style={styles.statusLoadingText}>Checking learning progress...</Text>
          </View>
        ) : (
          <View style={styles.personalizedCardsGrid}>
            {/* Alphabet Practice Card */}
            <View style={styles.personalizedCard}>
              <View style={styles.personalizedCardHeader}>
                <Text style={styles.personalizedCardEmoji}>🔤</Text>
                <View style={styles.personalizedCardTitleWrap}>
                  <Text style={styles.personalizedCardTitle}>Alphabet Practice</Text>
                  <Text style={styles.personalizedCardDesc}>
                    {personalizedStatus?.lettersEligible
                      ? `Questions from letters you completed: ${personalizedStatus.completedAlphabets.join(', ')}`
                      : 'Complete at least 2 alphabets in Learn to unlock'}
                  </Text>
                </View>
              </View>

              <View style={styles.personalizedProgressRow}>
                <View
                  style={[
                    styles.eligibilityPill,
                    personalizedStatus?.lettersEligible
                      ? styles.eligibilityPillActive
                      : styles.eligibilityPillInactive,
                  ]}
                >
                  <Text style={styles.eligibilityPillText}>
                    {personalizedStatus?.lettersEligible
                      ? `✓ ${personalizedStatus.completedAlphabets.length} Letters Learned`
                      : `🔒 ${personalizedStatus?.completedAlphabets.length || 0} / 2 Learned`}
                  </Text>
                </View>
              </View>

              {personalizedStatus?.lettersEligible ? (
                <Pressable
                  style={[
                    styles.startPersonalizedBtn,
                    generatingCategory === 'Letters' && styles.btnDisabled,
                  ]}
                  disabled={generatingCategory !== null}
                  onPress={() => handleStartPersonalizedTest('Letters')}
                >
                  {generatingCategory === 'Letters' ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Text style={styles.startPersonalizedBtnText}>
                      Start Alphabet Quiz →
                    </Text>
                  )}
                </Pressable>
              ) : (
                <View style={styles.lockedBox}>
                  <Text style={styles.lockedMessage}>
                    Complete {2 - (personalizedStatus?.completedAlphabets.length || 0)} more{' '}
                    {2 - (personalizedStatus?.completedAlphabets.length || 0) === 1 ? 'letter' : 'letters'} in Learn to unlock this quiz.
                  </Text>
                  {onNavigateTab && (
                    <Pressable
                      style={styles.goToLearnBtn}
                      onPress={() => onNavigateTab('Learn')}
                    >
                      <Text style={styles.goToLearnBtnText}>Open Learn Module →</Text>
                    </Pressable>
                  )}
                </View>
              )}
            </View>

            {/* Number Practice Card */}
            <View style={styles.personalizedCard}>
              <View style={styles.personalizedCardHeader}>
                <Text style={styles.personalizedCardEmoji}>🔢</Text>
                <View style={styles.personalizedCardTitleWrap}>
                  <Text style={styles.personalizedCardTitle}>Number Practice</Text>
                  <Text style={styles.personalizedCardDesc}>
                    {personalizedStatus?.numbersEligible
                      ? `Questions from numbers you completed: ${personalizedStatus.completedNumbers.join(', ')}`
                      : 'Complete at least 2 numbers in Learn to unlock'}
                  </Text>
                </View>
              </View>

              <View style={styles.personalizedProgressRow}>
                <View
                  style={[
                    styles.eligibilityPill,
                    personalizedStatus?.numbersEligible
                      ? styles.eligibilityPillActive
                      : styles.eligibilityPillInactive,
                  ]}
                >
                  <Text style={styles.eligibilityPillText}>
                    {personalizedStatus?.numbersEligible
                      ? `✓ ${personalizedStatus.completedNumbers.length} Numbers Learned`
                      : `🔒 ${personalizedStatus?.completedNumbers.length || 0} / 2 Learned`}
                  </Text>
                </View>
              </View>

              {personalizedStatus?.numbersEligible ? (
                <Pressable
                  style={[
                    styles.startPersonalizedBtn,
                    generatingCategory === 'Numbers' && styles.btnDisabled,
                  ]}
                  disabled={generatingCategory !== null}
                  onPress={() => handleStartPersonalizedTest('Numbers')}
                >
                  {generatingCategory === 'Numbers' ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Text style={styles.startPersonalizedBtnText}>
                      Start Number Quiz →
                    </Text>
                  )}
                </Pressable>
              ) : (
                <View style={styles.lockedBox}>
                  <Text style={styles.lockedMessage}>
                    Complete {2 - (personalizedStatus?.completedNumbers.length || 0)} more{' '}
                    {2 - (personalizedStatus?.completedNumbers.length || 0) === 1 ? 'number' : 'numbers'} in Learn to unlock this quiz.
                  </Text>
                  {onNavigateTab && (
                    <Pressable
                      style={styles.goToLearnBtn}
                      onPress={() => onNavigateTab('Learn')}
                    >
                      <Text style={styles.goToLearnBtnText}>Open Learn Module →</Text>
                    </Pressable>
                  )}
                </View>
              )}
            </View>

            {/* Combined Practice Card */}
            <View style={styles.personalizedCard}>
              <View style={styles.personalizedCardHeader}>
                <Text style={styles.personalizedCardEmoji}>🔠</Text>
                <View style={styles.personalizedCardTitleWrap}>
                  <Text style={styles.personalizedCardTitle}>Combined Practice</Text>
                  <Text style={styles.personalizedCardDesc}>
                    {personalizedStatus?.combinedEligible
                      ? 'Mix of completed letters and numbers for comprehensive practice.'
                      : 'Complete at least 2 letters or numbers in Learn to unlock'}
                  </Text>
                </View>
              </View>

              <View style={styles.personalizedProgressRow}>
                <View
                  style={[
                    styles.eligibilityPill,
                    personalizedStatus?.combinedEligible
                      ? styles.eligibilityPillActive
                      : styles.eligibilityPillInactive,
                  ]}
                >
                  <Text style={styles.eligibilityPillText}>
                    {personalizedStatus?.combinedEligible
                      ? `✓ ${(personalizedStatus.completedAlphabets.length || 0) + (personalizedStatus.completedNumbers.length || 0)} Characters Ready`
                      : `🔒 Locked`}
                  </Text>
                </View>
              </View>

              {personalizedStatus?.combinedEligible ? (
                <Pressable
                  style={[
                    styles.startPersonalizedBtn,
                    generatingCategory === 'Combined' && styles.btnDisabled,
                  ]}
                  disabled={generatingCategory !== null}
                  onPress={() => handleStartPersonalizedTest('Combined')}
                >
                  {generatingCategory === 'Combined' ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Text style={styles.startPersonalizedBtnText}>
                      Start Combined Quiz →
                    </Text>
                  )}
                </Pressable>
              ) : (
                <View style={styles.lockedBox}>
                  <Text style={styles.lockedMessage}>
                    Learn at least 2 characters in the Learn module to unlock combined practice.
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}
      </View>

      {/* Curriculum Quizzes Section */}
      <View style={styles.curriculumSectionHeader}>
        <Text style={styles.sectionHeading}>Curriculum Quizzes from Teacher 📋</Text>
        <Text style={styles.sectionSubtitle}>
          Official published quizzes prepared by your administrators and teachers.
        </Text>
      </View>

      {/* Tests Content */}
      {loadingTests ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.purple} />
          <Text style={styles.loadingMessage}>Loading available tests...</Text>
        </View>
      ) : testsError ? (
        <View style={styles.stateCard}>
          <Text style={styles.stateIcon}>⚠️</Text>
          <Text style={styles.stateTitle}>Unable to Load Tests</Text>
          <Text style={styles.stateDesc}>{testsError}</Text>
          <Pressable style={styles.actionBtnPrimary} onPress={fetchTests}>
            <Text style={styles.actionBtnText}>🔄 Retry</Text>
          </Pressable>
        </View>
      ) : tests.length === 0 ? (
        <View style={styles.stateCard}>
          <Text style={styles.stateIcon}>📚</Text>
          <Text style={styles.stateTitle}>No Tests Published Yet</Text>
          <Text style={styles.stateSubtitle}>
            There are no published tests right now. Check back soon after your
            teacher or administrator publishes a new test!
          </Text>
          <Pressable style={styles.actionBtnPrimary} onPress={fetchTests}>
            <Text style={styles.actionBtnText}>🔄 Refresh Tests</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.testListContainer}>
          {tests.map((test) => {
            const questionCount = test.questions?.length ?? 0;

            return (
              <View key={test._id} style={styles.testCard}>
                <View style={styles.testCardHeader}>
                  <View style={styles.testTitleWrap}>
                    <Text style={styles.testTitleText} numberOfLines={2}>
                      {test.title}
                    </Text>
                    {test.description ? (
                      <Text style={styles.testDescText} numberOfLines={3}>
                        {test.description}
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.testCardIconWrap}>
                    <Text style={styles.testCardIcon}>🎯</Text>
                  </View>
                </View>

                {/* Tags row */}
                <View style={styles.testMetaTagsRow}>
                  <View style={styles.metaBadge}>
                    <Text style={styles.metaBadgeText}>{test.category}</Text>
                  </View>
                  <View style={styles.metaBadge}>
                    <Text style={styles.metaBadgeText}>{test.difficulty}</Text>
                  </View>
                  <View style={styles.metaBadge}>
                    <Text style={styles.metaBadgeText}>{test.language}</Text>
                  </View>
                  {questionCount > 0 && (
                    <View style={styles.metaBadgeCount}>
                      <Text style={styles.metaBadgeCountText}>
                        {questionCount} {questionCount === 1 ? 'Question' : 'Questions'}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Start Button */}
                <Pressable
                  style={styles.startTestButton}
                  onPress={() => handleStartTest(test._id)}
                >
                  <Text style={styles.startTestButtonText}>Start Quiz Now →</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      {/* Helpful Braille touch tip */}
      <View style={styles.practiceTip}>
        <Text style={styles.practiceTipEmoji}>💡</Text>
        <View style={styles.encouragementCopy}>
          <Text style={styles.encouragementTitle}>Touch tip</Text>
          <Text style={styles.encouragementText}>
            Braille Grade 1 maps letter-by-letter. Look closely at the raised
            circles before picking your answer.
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screenWrapper: {
    flex: 1,
  },
  pageEyebrow: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.coral,
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  pageTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.ink,
    marginBottom: 4,
  },
  pageTitleSmall: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.ink,
  },
  pageDescription: {
    fontSize: 14,
    color: Colors.muted,
    lineHeight: 20,
    marginBottom: 16,
  },
  modeTabsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  activeTabIndicator: {
    backgroundColor: Colors.purple,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  activeTabText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 12,
  },
  inactiveTabBtn: {
    backgroundColor: Colors.card,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  inactiveTabText: {
    color: Colors.ink,
    fontWeight: '700',
    fontSize: 12,
  },
  centerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  loadingMessage: {
    marginTop: 12,
    fontSize: 13,
    color: Colors.muted,
  },
  stateCard: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginVertical: 16,
  },
  stateIcon: {
    fontSize: 40,
    marginBottom: 8,
  },
  stateTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.ink,
    marginBottom: 4,
  },
  stateSubtitle: {
    fontSize: 13,
    color: Colors.muted,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  stateDesc: {
    fontSize: 13,
    color: Colors.danger,
    textAlign: 'center',
    marginBottom: 14,
  },
  actionBtnPrimary: {
    backgroundColor: Colors.purple,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  actionBtnSecondary: {
    backgroundColor: Colors.purpleLight,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnSecondaryText: {
    color: Colors.purple,
    fontWeight: '800',
    fontSize: 13,
  },
  testListContainer: {
    gap: 14,
    marginBottom: 18,
  },
  testCard: {
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  testCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  testTitleWrap: {
    flex: 1,
    marginRight: 10,
  },
  testTitleText: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.ink,
  },
  testDescText: {
    fontSize: 12,
    color: Colors.muted,
    marginTop: 4,
    lineHeight: 16,
  },
  testCardIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.purpleLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  testCardIcon: {
    fontSize: 20,
  },
  testMetaTagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 14,
  },
  metaBadge: {
    backgroundColor: '#F3EFEA',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  metaBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.ink,
  },
  metaBadgeCount: {
    backgroundColor: Colors.mint,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  metaBadgeCountText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.green,
  },
  startTestButton: {
    backgroundColor: Colors.coral,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startTestButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  practiceTip: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    gap: 12,
    marginTop: 10,
    marginBottom: 20,
  },
  practiceTipEmoji: {
    fontSize: 24,
  },
  encouragementCopy: {
    flex: 1,
  },
  encouragementTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.ink,
  },
  encouragementText: {
    fontSize: 12,
    color: Colors.muted,
    marginTop: 2,
    lineHeight: 16,
  },

  // Quiz Taking UI Styles
  quizHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  backButton: {
    backgroundColor: '#EBE5DF',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  backButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.ink,
  },
  progressCounterWrap: {
    alignItems: 'center',
  },
  progressCounterText: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.ink,
  },
  pointsBadge: {
    backgroundColor: Colors.yellowLight,
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 8,
  },
  pointsBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.yellow,
  },
  progressBarTrack: {
    height: 6,
    backgroundColor: '#ECE7E1',
    borderRadius: 3,
    marginBottom: 16,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: Colors.purple,
    borderRadius: 3,
  },
  questionCard: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
  },
  questionPrompt: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.ink,
    textAlign: 'center',
    marginBottom: 14,
  },
  brailleDisplayArea: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    backgroundColor: '#FAF8FC',
    borderRadius: 16,
    marginBottom: 16,
  },

  // Dual Input Controls
  answerMethodHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  chooseLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.muted,
  },
  voiceControlsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quizVoiceLangPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3EFEA',
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2DDD6',
  },
  quizVoiceLangPillHindi: {
    backgroundColor: Colors.purpleLight,
    borderColor: Colors.purple,
  },
  quizVoiceLangPillMarathi: {
    backgroundColor: Colors.coralLight,
    borderColor: Colors.coral,
  },
  quizVoiceLangPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.ink,
  },
  voiceAnswerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.coralLight,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.coral,
  },
  voiceAnswerBtnListening: {
    backgroundColor: '#FFD4CC',
    borderColor: Colors.coral,
  },
  voiceAnswerBtnIcon: {
    fontSize: 14,
  },
  voiceAnswerBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.coral,
  },
  listeningActiveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFE9E4',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.coral,
  },
  listeningActiveText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: Colors.coral,
    marginLeft: 8,
    marginRight: 8,
  },
  stopListeningBtn: {
    backgroundColor: Colors.coral,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  stopListeningBtnText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  voiceFeedbackCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 10,
    borderWidth: 1,
  },
  voiceFeedbackSuccess: {
    backgroundColor: Colors.mint,
    borderColor: Colors.green,
  },
  voiceFeedbackRetry: {
    backgroundColor: Colors.yellowLight,
    borderColor: Colors.yellow,
  },
  voiceFeedbackIcon: {
    fontSize: 14,
  },
  voiceFeedbackText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.ink,
    flex: 1,
  },
  voiceErrorText: {
    color: Colors.danger,
    fontSize: 11,
    marginBottom: 8,
    textAlign: 'center',
  },

  // Options Container
  optionsContainer: {
    gap: 10,
  },
  quizOptionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8F6F4',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  quizOptionPillSelected: {
    borderColor: Colors.purple,
    backgroundColor: Colors.purpleLight,
  },
  optionRadioCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: Colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  optionRadioCircleSelected: {
    borderColor: Colors.purple,
  },
  optionRadioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.purple,
  },
  optionLabelText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.ink,
    flex: 1,
  },
  optionLabelTextSelected: {
    color: Colors.purple,
    fontWeight: '800',
  },
  selectedStatusLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.purple,
  },
  selectionConfirmedNotice: {
    marginTop: 12,
    backgroundColor: '#FAF8FC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.purpleLight,
  },
  selectionConfirmedText: {
    fontSize: 11,
    color: Colors.muted,
    textAlign: 'center',
  },
  selectionConfirmedBold: {
    color: Colors.purple,
    fontWeight: '800',
  },
  errorBanner: {
    backgroundColor: Colors.dangerLight,
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  errorBannerText: {
    color: Colors.danger,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  navigationControlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 20,
  },
  navStepBtn: {
    flex: 1,
    backgroundColor: '#ECE7E1',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navStepBtnDisabled: {
    opacity: 0.4,
  },
  navStepBtnText: {
    color: Colors.ink,
    fontWeight: '700',
    fontSize: 13,
  },
  navStepBtnPrimary: {
    flex: 1,
    backgroundColor: Colors.purple,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navStepBtnPrimaryText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  submitQuizBtn: {
    flex: 1,
    backgroundColor: Colors.coral,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitQuizBtnDisabled: {
    opacity: 0.6,
  },
  submitQuizBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },

  // Results View Styles
  resultHeroCard: {
    backgroundColor: Colors.card,
    borderRadius: 22,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 18,
  },
  resultHeroEmoji: {
    fontSize: 48,
    marginBottom: 6,
  },
  resultHeroTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.ink,
    marginBottom: 4,
  },
  resultHeroSubtitle: {
    fontSize: 13,
    color: Colors.muted,
    marginBottom: 14,
    textAlign: 'center',
  },
  hearResultsVoiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.purpleLight,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.purple,
  },
  hearResultsVoiceBtnText: {
    color: Colors.purple,
    fontSize: 12,
    fontWeight: '800',
  },
  scoreRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  scoreBox: {
    flex: 1,
    backgroundColor: '#F9F7F5',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  scoreValue: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.ink,
  },
  scoreLabel: {
    fontSize: 11,
    color: Colors.muted,
    fontWeight: '600',
    marginTop: 2,
  },
  reviewInstructionText: {
    fontSize: 12,
    color: Colors.muted,
    marginBottom: 12,
  },
  reviewList: {
    gap: 12,
    marginBottom: 20,
  },
  reviewItemCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
  },
  reviewItemCardCorrect: {
    borderColor: '#C6EED8',
  },
  reviewItemCardIncorrect: {
    borderColor: '#FFD4CC',
  },
  reviewItemTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  reviewStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  reviewStatusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  statusCorrectText: {
    color: Colors.green,
  },
  statusIncorrectText: {
    color: Colors.danger,
  },
  reviewRightHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  reviewSpeakBtn: {
    backgroundColor: Colors.blueLight,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  reviewSpeakBtnText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.blue,
  },
  reviewMarksText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.muted,
  },
  reviewPromptText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.ink,
    marginBottom: 8,
  },
  reviewBrailleWrap: {
    alignItems: 'center',
    paddingVertical: 10,
    backgroundColor: '#FAF8FC',
    borderRadius: 10,
    marginBottom: 10,
  },
  answerComparisonRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 6,
  },
  answerCol: {
    flex: 1,
  },
  answerColHeading: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.muted,
  },
  answerColValue: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 2,
  },
  answerColValueCorrect: {
    color: Colors.green,
    fontWeight: '800',
  },
  answerColValueIncorrect: {
    color: Colors.danger,
    fontWeight: '800',
  },
  explanationBox: {
    backgroundColor: '#FFFBEA',
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
  },
  explanationLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.yellow,
    marginBottom: 2,
  },
  explanationText: {
    fontSize: 12,
    color: Colors.ink,
    lineHeight: 16,
  },
  resultActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },

  // History View Styles
  historyHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  refreshIconBtn: {
    padding: 6,
  },
  refreshIconText: {
    fontSize: 18,
  },
  historyList: {
    gap: 12,
    marginBottom: 20,
  },
  historyCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  historyTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  historyTestTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.ink,
    flex: 1,
    marginRight: 8,
  },
  historyScoreBadge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  badgePass: {
    backgroundColor: Colors.mint,
  },
  badgeNeedsWork: {
    backgroundColor: Colors.coralLight,
  },
  historyScoreBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.ink,
  },
  historyTagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  tag: {
    backgroundColor: '#F3EFEA',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tagText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.ink,
  },
  historyFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F5F2EF',
  },
  historyStatsText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.muted,
  },
  historyDateText: {
    fontSize: 10,
    color: Colors.muted,
  },

  // Personalized Practice Styles
  personalizedSection: {
    marginBottom: 24,
    backgroundColor: '#FDFCF7',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#F0EAD6',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  sectionHeading: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.ink,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: Colors.muted,
    lineHeight: 18,
    marginBottom: 14,
  },
  statusLoadingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    gap: 8,
  },
  statusLoadingText: {
    fontSize: 13,
    color: Colors.muted,
  },
  personalizedCardsGrid: {
    gap: 14,
  },
  personalizedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  personalizedCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 10,
    gap: 12,
  },
  personalizedCardEmoji: {
    fontSize: 28,
  },
  personalizedCardTitleWrap: {
    flex: 1,
  },
  personalizedCardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.ink,
    marginBottom: 2,
  },
  personalizedCardDesc: {
    fontSize: 12,
    color: Colors.muted,
    lineHeight: 16,
  },
  personalizedProgressRow: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  eligibilityPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  eligibilityPillActive: {
    backgroundColor: '#E8F5E9',
  },
  eligibilityPillInactive: {
    backgroundColor: '#FFF3E0',
  },
  eligibilityPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.ink,
  },
  startPersonalizedBtn: {
    backgroundColor: Colors.purple,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startPersonalizedBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  lockedBox: {
    backgroundColor: '#FAF8F5',
    borderRadius: 10,
    padding: 10,
    gap: 8,
  },
  lockedMessage: {
    fontSize: 12,
    color: '#8A7B6C',
    lineHeight: 16,
  },
  goToLearnBtn: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.yellow,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  goToLearnBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.ink,
  },
  curriculumSectionHeader: {
    marginBottom: 12,
  },
});
