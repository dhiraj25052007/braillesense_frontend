import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BrailleCell } from '../../components/BrailleCell';
import { SectionTitle } from '../../components/SectionTitle';
import { Colors, brailleDotsToUnicode } from '../../constants/theme';
import { useStt } from '../../hooks/useStt';
import {
  getSavedVoiceLanguage,
  saveVoiceLanguage,
  speakLessonItem,
  stopSpeaking,
  VoiceLanguage,
} from '../../services/voiceService';
import type { Lesson, LessonItem } from '../../types';

export type LearnScreenProps = {
  lessons: Lesson[];
  loading: boolean;
  errorMessage: string;
  onRetry: () => void;
  completedItems: string[];
  onToggleComplete: (identifier: string) => void;
  selectedLessonId?: string | null;
  onSelectLessonId?: (id: string) => void;
  onVerifyLesson?: (id: string) => Promise<Lesson | null>;
};

const CARD_COLORS = [
  Colors.coralLight,
  Colors.purpleLight,
  Colors.blueLight,
  Colors.mint,
  Colors.yellowLight,
];

export function LearnScreen({
  lessons,
  loading,
  errorMessage,
  onRetry,
  completedItems,
  onToggleComplete,
  selectedLessonId,
  onSelectLessonId,
  onVerifyLesson,
}: LearnScreenProps) {
  // Find current active lesson
  const activeLesson =
    lessons.find((l) => l._id === selectedLessonId) ?? lessons[0] ?? null;

  const [selectedCharIndex, setSelectedCharIndex] = useState(0);
  const [verifyingLesson, setVerifyingLesson] = useState(false);
  const [verificationError, setVerificationError] = useState('');

  // Voice / TTS states
  const [speaking, setSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [voiceCommandFeedback, setVoiceCommandFeedback] = useState('');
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

  const activeLessonId = activeLesson?._id;
  const lessonLanguage = activeLesson?.language ?? 'English';

  const activeContent: LessonItem[] = activeLesson?.content ?? [];
  const selectedItem: LessonItem | undefined =
    activeContent[selectedCharIndex] ?? activeContent[0];

  const itemIdentifier = selectedItem
    ? `${activeLesson?._id}_${selectedItem.character}`
    : '';
  const isItemComplete = completedItems.includes(itemIdentifier);

  // References for unmount safety
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopSpeaking().catch(() => {});
    };
  }, []);

  // When active lesson changes, reset selected item and verify
  useEffect(() => {
    setSelectedCharIndex(0);
    setVerificationError('');
    stopSpeaking().catch(() => {});

    if (activeLessonId && onVerifyLesson) {
      let isMounted = true;
      setVerifyingLesson(true);
      onVerifyLesson(activeLessonId)
        .then((verified) => {
          if (!isMounted) return;
          if (!verified) {
            setVerificationError(
              'This lesson is no longer available or has been unpublished.',
            );
          }
        })
        .catch((err) => {
          if (!isMounted) return;
          setVerificationError(
            err instanceof Error
              ? err.message
              : 'Could not verify lesson availability.',
          );
        })
        .finally(() => {
          if (isMounted) setVerifyingLesson(false);
        });

      return () => {
        isMounted = false;
      };
    }
  }, [activeLessonId, onVerifyLesson]);

  // Handle Play / Speak current item
  const handlePlayVoice = useCallback(async () => {
    if (!selectedItem) return;
    setSpeaking(true);
    try {
      await speakLessonItem(
        selectedItem.character,
        selectedItem.explanation,
        voiceLanguage,
      );
    } catch {
      // Graceful fallback
    } finally {
      if (isMountedRef.current) {
        setSpeaking(false);
      }
    }
  }, [selectedItem, voiceLanguage]);

  // Handle Stop Speaking
  const handleStopVoice = useCallback(async () => {
    await stopSpeaking();
    if (isMountedRef.current) {
      setSpeaking(false);
    }
  }, []);

  // Auto-speak when character changes (if autoSpeak is on)
  useEffect(() => {
    if (!autoSpeak || !selectedItem) return;

    let timeoutId = setTimeout(() => {
      handlePlayVoice();
    }, 250);

    return () => {
      clearTimeout(timeoutId);
      stopSpeaking().catch(() => {});
    };
  }, [selectedCharIndex, activeLessonId, autoSpeak, handlePlayVoice]);

  // Manual Previous / Next Handlers
  const handleNextChar = useCallback(() => {
    if (selectedCharIndex < activeContent.length - 1) {
      setSelectedCharIndex((prev) => prev + 1);
    }
  }, [selectedCharIndex, activeContent.length]);

  const handlePrevChar = useCallback(() => {
    if (selectedCharIndex > 0) {
      setSelectedCharIndex((prev) => prev - 1);
    }
  }, [selectedCharIndex]);

  // STT Voice Commands Handler
  const processVoiceCommand = useCallback(
    (spokenText: string) => {
      const lower = spokenText.trim().toLowerCase();
      setVoiceCommandFeedback(`Heard: "${spokenText}"`);
      setTimeout(() => setVoiceCommandFeedback(''), 3000);

      if (
        lower.includes('next') ||
        lower.includes('अगला') ||
        lower.includes('आगे') ||
        lower.includes('पुढे') ||
        lower.includes('पुढील')
      ) {
        handleNextChar();
      } else if (
        lower.includes('previous') ||
        lower.includes('prev') ||
        lower.includes('back') ||
        lower.includes('go back') ||
        lower.includes('पिछला') ||
        lower.includes('पीछे') ||
        lower.includes('मागे') ||
        lower.includes('मागील')
      ) {
        handlePrevChar();
      } else if (
        lower.includes('repeat') ||
        lower.includes('again') ||
        lower.includes('फिर से') ||
        lower.includes('दोहराओ') ||
        lower.includes('पुन्हा') ||
        lower.includes('परत')
      ) {
        handlePlayVoice();
      } else if (
        lower.includes('stop') ||
        lower.includes('रुको') ||
        lower.includes('बंद') ||
        lower.includes('थांबा')
      ) {
        handleStopVoice();
      }
    },
    [handleNextChar, handlePrevChar, handlePlayVoice, handleStopVoice],
  );

  const {
    listening: isListeningCommand,
    startListening: startCommandListening,
    stopListening: stopCommandListening,
    sttError: commandError,
    available: sttAvailable,
  } = useStt({
    language: voiceLanguage,
    onResult: (text) => processVoiceCommand(text),
  });

  // 1. Loading State
  if (loading && lessons.length === 0) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={Colors.coral} />
        <Text style={styles.stateTitle}>Loading Braille lessons...</Text>
        <Text style={styles.stateSubtitle}>
          Fetching published curriculum from the backend
        </Text>
      </View>
    );
  }

  // 2. Error State
  if (errorMessage && lessons.length === 0) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.stateIcon}>⚠️</Text>
        <Text style={styles.stateTitle}>Unable to Load Lessons</Text>
        <Text style={styles.errorText}>{errorMessage}</Text>
        <Pressable style={styles.retryButton} onPress={onRetry}>
          <Text style={styles.retryButtonText}>🔄 Try Again</Text>
        </Pressable>
      </View>
    );
  }

  // 3. Empty State (No published lessons in backend)
  if (lessons.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.stateIcon}>📚</Text>
        <Text style={styles.stateTitle}>No Lessons Available Yet</Text>
        <Text style={styles.stateSubtitle}>
          There are currently no published lessons available from the backend.
          Check back once an administrator publishes new lessons!
        </Text>
        <Pressable style={styles.refreshButton} onPress={onRetry}>
          <Text style={styles.refreshButtonText}>🔄 Refresh Lessons</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <>
      <Text style={styles.pageEyebrow}>EXPLORE AND DISCOVER</Text>
      <Text style={styles.pageTitle}>Let's learn! 📚</Text>
      <Text style={styles.pageDescription}>
        Select a lesson and explore real Braille patterns from your curriculum.
      </Text>

      {/* Lesson Selector if multiple lessons are published */}
      {lessons.length > 1 && (
        <View style={styles.lessonSelectorWrap}>
          <Text style={styles.selectorLabel}>Choose a lesson:</Text>
          <View style={styles.lessonTabsRow}>
            {lessons.map((lesson) => {
              const isSelected = lesson._id === activeLesson?._id;
              return (
                <Pressable
                  key={lesson._id}
                  onPress={() => onSelectLessonId?.(lesson._id)}
                  style={[
                    styles.lessonTabChip,
                    isSelected && styles.lessonTabChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.lessonTabChipText,
                      isSelected && styles.lessonTabChipTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {lesson.title}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {/* Active Lesson Hero Banner */}
      <View style={styles.learnHero}>
        <Text style={styles.learnHeroEmoji}>💡</Text>
        <View style={styles.learnHeroCopy}>
          <Text style={styles.learnHeroTitle}>{activeLesson.title}</Text>
          <Text style={styles.learnHeroText}>{activeLesson.description}</Text>
          <View style={styles.badgesRow}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{activeLesson.category}</Text>
            </View>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{activeLesson.difficulty}</Text>
            </View>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{activeLesson.language}</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Verification notice if backend returned error or unavailable */}
      {verifyingLesson && (
        <View style={styles.verifyingBanner}>
          <ActivityIndicator size="small" color={Colors.purple} />
          <Text style={styles.verifyingText}>Verifying lesson with backend...</Text>
        </View>
      )}

      {verificationError ? (
        <View style={styles.unavailableCard}>
          <Text style={styles.unavailableIcon}>⚠️</Text>
          <Text style={styles.unavailableTitle}>Lesson Unavailable</Text>
          <Text style={styles.unavailableText}>{verificationError}</Text>
        </View>
      ) : activeContent.length === 0 ? (
        <View style={styles.emptyContentCard}>
          <Text style={styles.emptyContentText}>
            This lesson does not contain any characters yet.
          </Text>
        </View>
      ) : (
        <>
          <SectionTitle title="Characters in this lesson" />

          {/* Grid of Characters/Items in the Lesson */}
          <View style={styles.alphabetGrid}>
            {activeContent.map((item, index) => {
              const isSelected = index === selectedCharIndex;
              const id = `${activeLesson._id}_${item.character}`;
              const isDone = completedItems.includes(id);
              const cardColor = CARD_COLORS[index % CARD_COLORS.length];
              const unicodeSymbol = brailleDotsToUnicode(item.braillePattern);

              return (
                <Pressable
                  key={`${item.character}_${index}`}
                  onPress={() => setSelectedCharIndex(index)}
                  style={[
                    styles.alphabetCard,
                    { backgroundColor: cardColor },
                    isSelected && styles.alphabetCardSelected,
                  ]}
                >
                  <Text style={styles.alphabetLetter}>{item.character}</Text>
                  <Text style={styles.alphabetBraille}>{unicodeSymbol}</Text>
                  {isDone && (
                    <View style={styles.completedBadge}>
                      <Text style={styles.completedBadgeText}>✓</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>

          {/* Selected Character Detail Card */}
          {selectedItem && (
            <View style={styles.detailCard}>
              <View style={styles.detailTopHeaderRow}>
                <Text style={styles.detailEyebrow}>YOUR SELECTED CHARACTER</Text>
                <View style={styles.topControlsWrap}>
                  {/* Voice Language Toggle Pill */}
                  <Pressable
                    style={[
                      styles.voiceLangPill,
                      voiceLanguage === 'Hindi' && styles.voiceLangPillHindi,
                      voiceLanguage === 'Marathi' && styles.voiceLangPillMarathi,
                    ]}
                    onPress={handleToggleVoiceLanguage}
                  >
                    <Text style={styles.voiceLangPillText}>
                      🗣️ {voiceLanguage}
                    </Text>
                  </Pressable>

                  {/* Auto-Speech Toggle Pill */}
                  <Pressable
                    style={[
                      styles.autoSpeakPill,
                      autoSpeak && styles.autoSpeakPillActive,
                    ]}
                    onPress={() => setAutoSpeak((prev) => !prev)}
                  >
                    <Text
                      style={[
                        styles.autoSpeakPillText,
                        autoSpeak && styles.autoSpeakPillTextActive,
                      ]}
                    >
                      {autoSpeak ? '🔊 Auto: ON' : '🔈 Auto: OFF'}
                    </Text>
                  </Pressable>
                </View>
              </View>

              <Text style={styles.detailLetter}>{selectedItem.character}</Text>

              <View style={styles.brailleWrap}>
                <BrailleCell
                  pattern={selectedItem.braillePattern}
                  size={20}
                  activeColor={Colors.purple}
                />
              </View>

              <Text style={styles.detailCaption}>
                {selectedItem.explanation ||
                  `Braille pattern for ${selectedItem.character}`}
              </Text>

              {/* ── VOICE CONTROLS TOOLBAR ── */}
              <View style={styles.voiceToolbar}>
                {/* Play / Speaker Button */}
                <Pressable
                  style={[
                    styles.voiceActionBtn,
                    styles.voicePlayBtn,
                    speaking && styles.voiceBtnActive,
                  ]}
                  onPress={handlePlayVoice}
                >
                  <Text style={styles.voiceActionIcon}>
                    {speaking ? '🔊' : '🔈'}
                  </Text>
                  <Text style={styles.voiceActionText}>
                    {speaking ? 'Speaking...' : 'Play Voice'}
                  </Text>
                </Pressable>

                {/* Repeat Button */}
                <Pressable
                  style={[styles.voiceActionBtn, styles.voiceRepeatBtn]}
                  onPress={handlePlayVoice}
                >
                  <Text style={styles.voiceActionIcon}>🔁</Text>
                  <Text style={styles.voiceActionText}>Repeat</Text>
                </Pressable>

                {/* Stop Button */}
                <Pressable
                  style={[
                    styles.voiceActionBtn,
                    styles.voiceStopBtn,
                    !speaking && styles.voiceBtnMuted,
                  ]}
                  onPress={handleStopVoice}
                  disabled={!speaking}
                >
                  <Text style={styles.voiceActionIcon}>⏹</Text>
                  <Text style={styles.voiceActionText}>Stop</Text>
                </Pressable>

                {/* Voice Navigation Command Button */}
                {sttAvailable && (
                  <Pressable
                    style={[
                      styles.voiceActionBtn,
                      styles.voiceCommandBtn,
                      isListeningCommand && styles.voiceCommandBtnListening,
                    ]}
                    onPress={
                      isListeningCommand
                        ? stopCommandListening
                        : () => startCommandListening()
                    }
                  >
                    <Text style={styles.voiceActionIcon}>
                      {isListeningCommand ? '🔴' : '🎙️'}
                    </Text>
                    <Text style={styles.voiceActionText}>
                      {isListeningCommand ? 'Listening...' : 'Voice Nav'}
                    </Text>
                  </Pressable>
                )}
              </View>

              {/* Voice Command feedback / hints */}
              {isListeningCommand && (
                <View style={styles.listeningBadge}>
                  <Text style={styles.listeningBadgeText}>
                    {voiceLanguage === 'Marathi'
                      ? 'म्हणा "पुढे", "मागे", "पुन्हा", किंवा "थांबा"'
                      : voiceLanguage === 'Hindi'
                      ? 'बोलें "अगला", "पिछला", "फिर से", या "रुको"'
                      : 'Say "Next", "Previous", "Repeat", or "Stop"'}
                  </Text>
                </View>
              )}

              {!!voiceCommandFeedback && (
                <View style={styles.feedbackBadge}>
                  <Text style={styles.feedbackBadgeText}>
                    {voiceCommandFeedback}
                  </Text>
                </View>
              )}

              {!!commandError && (
                <Text style={styles.commandErrorText}>{commandError}</Text>
              )}

              {/* 6-dot legend showing which dots are active */}
              <View style={styles.dotLegend}>
                {[1, 2, 3, 4, 5, 6].map((dot) => {
                  const isDotRaised = selectedItem.braillePattern.includes(dot);
                  return (
                    <View
                      key={dot}
                      style={[
                        styles.dotLegendItem,
                        {
                          backgroundColor: isDotRaised
                            ? Colors.purpleLight
                            : '#F6F3F8',
                          borderColor: isDotRaised
                            ? Colors.purple
                            : 'transparent',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.dotLegendText,
                          isDotRaised && styles.dotLegendTextRaised,
                        ]}
                      >
                        {dot}
                      </Text>
                    </View>
                  );
                })}
              </View>

              {/* Character Navigation Buttons (Next / Previous) alongside voice navigation */}
              <View style={styles.charNavRow}>
                <Pressable
                  style={[
                    styles.charNavBtn,
                    selectedCharIndex === 0 && styles.charNavBtnDisabled,
                  ]}
                  onPress={handlePrevChar}
                  disabled={selectedCharIndex === 0}
                >
                  <Text style={styles.charNavBtnText}>← Previous</Text>
                </Pressable>

                <Text style={styles.charNavCounter}>
                  {selectedCharIndex + 1} of {activeContent.length}
                </Text>

                <Pressable
                  style={[
                    styles.charNavBtn,
                    selectedCharIndex === activeContent.length - 1 &&
                      styles.charNavBtnDisabled,
                  ]}
                  onPress={handleNextChar}
                  disabled={selectedCharIndex === activeContent.length - 1}
                >
                  <Text style={styles.charNavBtnText}>Next →</Text>
                </Pressable>
              </View>

              <Pressable
                style={[
                  styles.primaryWideButton,
                  isItemComplete && styles.primaryWideButtonDone,
                ]}
                onPress={() => onToggleComplete(itemIdentifier)}
              >
                <Text style={styles.primaryButtonText}>
                  {isItemComplete
                    ? 'Mark as not practiced'
                    : '✓ Mark as learned'}
                </Text>
              </Pressable>
            </View>
          )}
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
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
  pageDescription: {
    fontSize: 14,
    color: Colors.muted,
    lineHeight: 20,
    marginBottom: 16,
  },
  centerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  stateIcon: {
    fontSize: 44,
    marginBottom: 12,
  },
  stateTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.ink,
    marginTop: 10,
    marginBottom: 6,
    textAlign: 'center',
  },
  stateSubtitle: {
    fontSize: 13,
    color: Colors.muted,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  errorContainer: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginVertical: 20,
  },
  errorText: {
    fontSize: 13,
    color: Colors.danger,
    textAlign: 'center',
    marginBottom: 16,
    marginTop: 4,
  },
  retryButton: {
    backgroundColor: Colors.coral,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  emptyContainer: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginVertical: 20,
  },
  refreshButton: {
    backgroundColor: Colors.purple,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
    marginTop: 16,
  },
  refreshButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  lessonSelectorWrap: {
    marginBottom: 14,
  },
  selectorLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.muted,
    marginBottom: 6,
  },
  lessonTabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  lessonTabChip: {
    backgroundColor: Colors.card,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  lessonTabChipActive: {
    backgroundColor: Colors.purple,
    borderColor: Colors.purple,
  },
  lessonTabChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.ink,
  },
  lessonTabChipTextActive: {
    color: '#FFFFFF',
  },
  learnHero: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 12,
    alignItems: 'center',
  },
  learnHeroEmoji: {
    fontSize: 32,
    marginRight: 14,
  },
  learnHeroCopy: {
    flex: 1,
  },
  learnHeroTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.ink,
  },
  learnHeroText: {
    fontSize: 12,
    color: Colors.muted,
    marginTop: 2,
    lineHeight: 16,
  },
  badgesRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 8,
  },
  badge: {
    backgroundColor: '#F3EFEA',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.ink,
  },
  verifyingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: Colors.purpleLight,
    borderRadius: 8,
    marginBottom: 10,
  },
  verifyingText: {
    fontSize: 11,
    color: Colors.purple,
    fontWeight: '600',
  },
  unavailableCard: {
    backgroundColor: Colors.dangerLight,
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    marginVertical: 10,
  },
  unavailableIcon: {
    fontSize: 28,
    marginBottom: 4,
  },
  unavailableTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.danger,
  },
  unavailableText: {
    fontSize: 12,
    color: Colors.danger,
    textAlign: 'center',
    marginTop: 2,
  },
  emptyContentCard: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  emptyContentText: {
    fontSize: 13,
    color: Colors.muted,
  },
  alphabetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
  },
  alphabetCard: {
    width: '30%',
    flexGrow: 1,
    aspectRatio: 1,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  alphabetCardSelected: {
    borderColor: Colors.purple,
  },
  alphabetLetter: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.ink,
  },
  alphabetBraille: {
    fontSize: 20,
    color: Colors.purple,
    marginTop: 2,
  },
  completedBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completedBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  detailCard: {
    backgroundColor: Colors.card,
    borderRadius: 22,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 20,
  },
  detailTopHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: 6,
  },
  detailEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.muted,
    letterSpacing: 0.5,
  },
  topControlsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  voiceLangPill: {
    backgroundColor: '#F3EFEA',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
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
    fontSize: 10,
    fontWeight: '700',
    color: Colors.ink,
  },
  autoSpeakPill: {
    backgroundColor: '#F3EFEA',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  autoSpeakPillActive: {
    backgroundColor: Colors.mint,
  },
  autoSpeakPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.muted,
  },
  autoSpeakPillTextActive: {
    color: Colors.green,
  },
  detailLetter: {
    fontSize: 48,
    fontWeight: '800',
    color: Colors.ink,
  },
  brailleWrap: {
    marginVertical: 12,
  },
  detailCaption: {
    fontSize: 13,
    color: Colors.muted,
    textAlign: 'center',
    marginBottom: 14,
    paddingHorizontal: 10,
  },
  // Voice Toolbar
  voiceToolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
    width: '100%',
  },
  voiceActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  voicePlayBtn: {
    backgroundColor: Colors.purpleLight,
    borderColor: Colors.purple,
  },
  voiceRepeatBtn: {
    backgroundColor: Colors.blueLight,
    borderColor: Colors.blue,
  },
  voiceStopBtn: {
    backgroundColor: Colors.dangerLight,
    borderColor: Colors.danger,
  },
  voiceCommandBtn: {
    backgroundColor: Colors.yellowLight,
    borderColor: Colors.yellow,
  },
  voiceCommandBtnListening: {
    backgroundColor: '#FFD4CC',
    borderColor: Colors.coral,
  },
  voiceBtnActive: {
    opacity: 0.8,
  },
  voiceBtnMuted: {
    opacity: 0.4,
  },
  voiceActionIcon: {
    fontSize: 14,
  },
  voiceActionText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.ink,
  },
  listeningBadge: {
    backgroundColor: Colors.yellowLight,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 8,
  },
  listeningBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.yellow,
  },
  feedbackBadge: {
    backgroundColor: Colors.mint,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 8,
  },
  feedbackBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.green,
  },
  commandErrorText: {
    fontSize: 11,
    color: Colors.danger,
    marginBottom: 6,
  },
  dotLegend: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  dotLegendItem: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  dotLegendText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.muted,
  },
  dotLegendTextRaised: {
    color: Colors.purple,
    fontWeight: '800',
  },
  charNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 14,
  },
  charNavBtn: {
    backgroundColor: '#ECE7E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  charNavBtnDisabled: {
    opacity: 0.4,
  },
  charNavBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.ink,
  },
  charNavCounter: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.muted,
  },
  primaryWideButton: {
    backgroundColor: Colors.coral,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 24,
    width: '100%',
    alignItems: 'center',
  },
  primaryWideButtonDone: {
    backgroundColor: '#7A8099',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
