import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BleConnectionCard } from '../BleConnectionCard';
import { BrailleCell } from '../BrailleCell';
import { HARDWARE_COMMANDS, type HardwareCommand } from '../../constants/ble';
import {
  getModuleCompletedCount,
  type LearnModuleDefinition,
  type LearnModuleItem,
} from '../../constants/learnModules';
import { Colors, brailleDotsToUnicode } from '../../constants/theme';
import { useBle } from '../../hooks/useBle';
import {
  speakLessonItem,
  stopSpeaking,
  type VoiceLanguage,
} from '../../services/voiceService';
import { learnMessage } from '../../constants/learnLocales';
import type { PreferredLanguage } from '../../types';
import { actionIcons } from '../../assets/icons';

function brailleDotsToByte(dots: number[]): number {
  return dots.reduce((value, dot) => value + 2 ** (dot - 1), 0);
}

export type LearnModuleScreenProps = {
  module: LearnModuleDefinition;
  preferredLanguage: PreferredLanguage;
  currentIndex: number;
  completedItems: string[];
  moduleCompletedBanner: boolean;
  moduleCompletionError?: string;
  verifyingLesson?: boolean;
  verificationError?: string;
  onBackToGrid: () => void;
  onRetry: () => void;
  onSelectIndex: (index: number) => void;
  onNext: () => void;
  onPrevious: () => void;
  onToggleItemComplete: (identifier: string) => void;
  onLearningInteraction?: () => void;
};

export function LearnModuleScreen({
  module,
  preferredLanguage,
  currentIndex,
  completedItems,
  moduleCompletedBanner,
  moduleCompletionError = '',
  verifyingLesson = false,
  verificationError = '',
  onBackToGrid,
  onRetry,
  onSelectIndex,
  onNext,
  onPrevious,
  onToggleItemComplete,
  onLearningInteraction,
}: LearnModuleScreenProps) {
  const items = module.items;
  const safeIndex =
    items.length > 0
      ? Math.min(Math.max(currentIndex, 0), items.length - 1)
      : 0;
  const selectedItem: LearnModuleItem | undefined = items[safeIndex];

  const isItemLearnt = selectedItem
    ? completedItems.includes(selectedItem.id)
    : false;
  const moduleLearntCount = getModuleCompletedCount(module, completedItems);
  const progressPct =
    items.length > 0
      ? Math.round(((safeIndex + 1) / items.length) * 100)
      : 0;

  // Voice / TTS states
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [hardwareCommandFeedback, setHardwareCommandFeedback] = useState('');
  const voiceLanguage: VoiceLanguage = preferredLanguage;
  const [showBleControls, setShowBleControls] = useState(false);
  const [selectedDots, setSelectedDots] = useState<number[]>(
    selectedItem?.braillePattern ?? [],
  );
  const [numberSequenceStep, setNumberSequenceStep] = useState(0);
  const [patternWriteError, setPatternWriteError] = useState('');

  const isPrologue = module.id === 'prologue';
  const isNumbersModule = module.id === 'numbers';
  const displayedDots = isPrologue
    ? selectedDots
    : selectedItem?.braillePattern ?? [];

  useEffect(() => {
    setSelectedDots(selectedItem?.braillePattern ?? []);
    setNumberSequenceStep(0);
    setPatternWriteError('');
  }, [module.id, selectedItem?.id, selectedItem?.braillePattern]);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopSpeaking().catch(() => { });
    };
  }, []);

  // Speak current learning item (reusing voiceService.speakLessonItem)
  const handlePlayVoice = useCallback(async () => {
    if (!selectedItem) return;
    try {
      await speakLessonItem(
        selectedItem.character,
        selectedItem.explanation,
        voiceLanguage,
      );
    } catch {
      // Graceful fallback
    }
  }, [selectedItem, voiceLanguage]);

  // Auto-speak when item changes (if autoSpeak is ON)
  useEffect(() => {
    if (!autoSpeak || !selectedItem) return;

    const timeoutId = setTimeout(() => {
      handlePlayVoice();
    }, 250);

    return () => {
      clearTimeout(timeoutId);
      stopSpeaking().catch(() => { });
    };
  }, [safeIndex, module.id, autoSpeak, handlePlayVoice, selectedItem]);

  // Existing Next / Previous handlers delegated to LearnScreen orchestrator
  const handleNextChar = useCallback(() => {
    onNext();
  }, [onNext]);

  const handlePrevChar = useCallback(() => {
    onPrevious();
  }, [onPrevious]);

  const bleStatusRef = useRef<string>('disconnected');
  const sendPatternRef = useRef<((dots: readonly number[]) => Promise<unknown>) | null>(null);

  // Repeat current item: replay voice and explicitly resend the active pattern.
  const handleRepeat = useCallback(() => {
    handlePlayVoice();
    if (bleStatusRef.current !== 'connected' || !selectedItem) return;
    if (isNumbersModule) {
      sendPatternRef.current?.([3, 4, 5, 6])
        .then(() => sendPatternRef.current?.(selectedItem.braillePattern))
        .catch(() => {});
    } else if (isPrologue) {
      sendPatternRef.current?.(selectedDots).catch(() => {});
    } else if (selectedItem.supportsBle) {
      sendPatternRef.current?.(selectedItem.braillePattern).catch(() => {});
    }
  }, [handlePlayVoice, isNumbersModule, isPrologue, selectedDots, selectedItem]);

  const hardwareFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  useEffect(() => {
    return () => {
      if (hardwareFeedbackTimerRef.current) {
        clearTimeout(hardwareFeedbackTimerRef.current);
      }
    };
  }, []);

  const handleHardwareCommand = useCallback(
    (command: HardwareCommand) => {
      onLearningInteraction?.();
      setHardwareCommandFeedback(
        learnMessage(preferredLanguage, 'hardwareButton', { command }),
      );
      if (hardwareFeedbackTimerRef.current) {
        clearTimeout(hardwareFeedbackTimerRef.current);
      }
      hardwareFeedbackTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) {
          setHardwareCommandFeedback('');
        }
      }, 2500);

      if (command === HARDWARE_COMMANDS.NEXT) {
        handleNextChar();
      } else if (command === HARDWARE_COMMANDS.BACK) {
        handlePrevChar();
      } else if (command === HARDWARE_COMMANDS.REPEAT) {
        handleRepeat();
      }
    },
    [handleNextChar, handlePrevChar, handleRepeat, onLearningInteraction, preferredLanguage],
  );

  const {
    status: bleStatus,
    deviceName: bleDeviceName,
    errorMessage: bleErrorMessage,
    lastSentLetter,
    sendBraillePattern,
    connect: connectBle,
    disconnect: disconnectBle,
    clearError: clearBleError,
  } = useBle({
    onHardwareCommand: handleHardwareCommand,
  });

  const sendPattern = useCallback(
    async (dots: readonly number[]) => {
      setPatternWriteError('');
      const result = await sendBraillePattern(dots);
      if (!result.sent) {
        setPatternWriteError(
          result.error || 'Connect to the Braille device before sending a pattern.',
        );
        return false;
      }
      return true;
    },
    [sendBraillePattern],
  );
  sendPatternRef.current = sendPattern;

  useEffect(() => {
    bleStatusRef.current = bleStatus;
  }, [bleStatus]);

  // Send one pattern when the active item changes or BLE reconnects.
  const prevModuleIdRef = useRef<string>(module.id);
  const lastSyncedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (bleStatus !== 'connected') {
      lastSyncedKeyRef.current = null;
      return;
    }

    if (prevModuleIdRef.current !== module.id) {
      prevModuleIdRef.current = module.id;
      lastSyncedKeyRef.current = null;
    }
    if (!selectedItem) return;

    let dots: readonly number[] | null = null;
    if (isPrologue) {
      dots = selectedDots;
    } else if (isNumbersModule) {
      dots = [3, 4, 5, 6];
    } else if (selectedItem.supportsBle) {
      dots = selectedItem.braillePattern;
    }

    const validDots =
      dots?.filter((dot) => dot >= 1 && dot <= 6) ?? [];
    if (dots !== null && dots.length !== validDots.length) return;
    if (!dots) return;
    if (dots.length === 0 && !isPrologue) return;

    const syncKey = isPrologue
      ? `${module.id}:${safeIndex}:${dots.join('.')}`
      : `${module.id}:${safeIndex}:${dots.join('.')}`;
    if (lastSyncedKeyRef.current === syncKey) {
      return;
    }
    lastSyncedKeyRef.current = syncKey;
    if (isNumbersModule) {
      sendPattern([3, 4, 5, 6])
        .then(() => sendPattern(selectedItem.braillePattern))
        .catch(() => {});
    } else {
      sendPattern(dots).catch(() => {});
    }
  }, [bleStatus, module.id, safeIndex, selectedItem, isPrologue, isNumbersModule, selectedDots, sendPattern]);

  const raisedDots = displayedDots.filter((d) => d >= 1 && d <= 6);
  const isLastItem = items.length > 0 && safeIndex === items.length - 1;
  const isAlphabetsModule = module.id === 'alphabets';

  return (
    <View style={styles.container}>
      {/* Top Navigation & Module Header */}
      <View style={styles.headerRow}>
        <Pressable
          onPress={() => {
            stopSpeaking().catch(() => { });
            onBackToGrid();
          }}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel={learnMessage(preferredLanguage, 'accessibilityBackModules')}
        >
          <Text style={styles.backBtnText}>
            {learnMessage(preferredLanguage, 'backToModules')}
          </Text>
        </Pressable>

        <View style={styles.headerCenter}>
          <View style={styles.moduleTitleRow}>
            <Image source={module.icon} style={styles.moduleHeaderIcon} resizeMode="contain" />
            <Text style={styles.moduleTitle} numberOfLines={1}>
              {module.title}
            </Text>
          </View>
          {items.length > 0 && (
            <Text style={styles.itemCounter}>
              {learnMessage(preferredLanguage, 'itemCounter', {
                current: safeIndex + 1,
                total: items.length,
                done: moduleLearntCount,
              })}
            </Text>
          )}
        </View>

        <Pressable
          onPress={() => setShowBleControls((prev) => !prev)}
          style={[
            styles.bleCompactPill,
            bleStatus === 'connected' && styles.bleCompactPillConnected,
          ]}
          accessibilityRole="button"
          accessibilityLabel={learnMessage(preferredLanguage, 'accessibilityToggleHardware')}
        >
          <Text
            style={[
              styles.bleCompactText,
              bleStatus === 'connected' && styles.bleCompactTextConnected,
            ]}
          >
            {bleStatus === 'connected' ? 'BLE ' : 'BLE'}
          </Text>
        </Pressable>
      </View>

      {showBleControls && (
        <BleConnectionCard
          status={bleStatus}
          preferredLanguage={preferredLanguage}
          deviceName={bleDeviceName}
          errorMessage={bleErrorMessage}
          lastSentLetter={lastSentLetter}
          currentCharacter={selectedItem?.character}
          isCurrentAlphabetSupported={Boolean(selectedItem?.supportsBle)}
          onConnect={connectBle}
          onDisconnect={disconnectBle}
          onDismissError={clearBleError}
        />
      )}

      {/* Progress Bar */}
      {items.length > 0 && (
        <View style={styles.progressSection}>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${progressPct}%`,
                  backgroundColor: module.accentColor,
                },
              ]}
            />
          </View>
        </View>
      )}

      {verifyingLesson && (
        <View style={styles.verifyingBanner}>
          <ActivityIndicator size="small" color={Colors.purple} />
          <Text style={styles.verifyingText}>
            {learnMessage(preferredLanguage, 'verifying')}
          </Text>
        </View>
      )}

      {!!verificationError && (
        <View style={styles.unavailableCard}>
          <Text style={styles.unavailableTitle}>
            {learnMessage(preferredLanguage, 'lessonUnavailable')}
          </Text>
          <Text style={styles.unavailableText}>{verificationError}</Text>
        </View>
      )}

      {moduleCompletedBanner && (
        <View style={styles.completedBanner}>
          <Text style={styles.completedBannerEmoji}></Text>
          <View style={styles.completedBannerCopy}>
            <Text style={styles.completedBannerTitle}>
              {learnMessage(preferredLanguage, 'moduleComplete', { module: module.title })}
            </Text>
            <Text style={styles.completedBannerText}>
              {learnMessage(preferredLanguage, 'moduleCompleteMessage')}
            </Text>
          </View>
          <Pressable
            onPress={onBackToGrid}
            style={styles.completedBannerBtn}
          >
            <Text style={styles.completedBannerBtnText}>
              {learnMessage(preferredLanguage, 'modules')}
            </Text>
          </Pressable>
        </View>
      )}

      {!!moduleCompletionError && (
        <View style={styles.blePausedNotice}>
          <Text style={styles.blePausedText}>{moduleCompletionError}</Text>
        </View>
      )}

      {/* Empty / Missing Content State */}
      {items.length === 0 || !selectedItem ? (
        <View style={styles.emptyCard}>
          <Image source={module.icon} style={styles.emptyIcon} resizeMode="contain" />
          <Text style={styles.emptyTitle}>
            {learnMessage(preferredLanguage, 'noModuleContent', { module: module.title })}
          </Text>
          <Text style={styles.emptyText}>
            {module.missingContentMessage ||
              learnMessage(preferredLanguage, 'noCurriculumItems')}
          </Text>
          <View style={styles.emptyActions}>
            <Pressable style={styles.refreshBtn} onPress={onRetry}>
              <Text style={styles.refreshBtnText}>
                {learnMessage(preferredLanguage, 'refresh')}
              </Text>
            </Pressable>
            <Pressable style={styles.backToGridBtn} onPress={onBackToGrid}>
              <Text style={styles.backToGridBtnText}>
                {learnMessage(preferredLanguage, 'backToModules')}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <>
          {/* Central Learning Card */}
          <View style={styles.learningCard}>
            {/* Top Controls Row */}
            <View style={styles.cardTopRow}>
              <View
                style={[
                  styles.learntStatusBadge,
                  isItemLearnt && styles.learntStatusBadgeDone,
                ]}
              >
                <Text
                  style={[
                    styles.learntStatusText,
                    isItemLearnt && styles.learntStatusTextDone,
                  ]}
                >
                  {learnMessage(
                    preferredLanguage,
                    isItemLearnt ? 'learned' : 'learning',
                  )}
                </Text>
              </View>

              <View style={styles.topRightControls}>
                <View
                  style={[
                    styles.voiceLangPill,
                  ]}
                >
                  <Text style={styles.voiceLangPillText}>
                    {voiceLanguage}
                  </Text>
                </View>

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
                    {learnMessage(preferredLanguage, autoSpeak ? 'autoOn' : 'autoOff')}
                  </Text>
                </Pressable>
              </View>
            </View>

            {!!selectedItem.subtitle && (
              <Text style={styles.itemSubtitle}>{selectedItem.subtitle}</Text>
            )}

            {/* Prominent Character / Word / Symbol Display */}
            <Text
              style={[
                styles.heroCharacter,
                selectedItem.character.length > 3 && styles.heroCharacterWord,
              ]}
            >
              {selectedItem.character}
            </Text>

            {/* Central Large 6-Dot Braille Cell */}
            <View style={styles.brailleShowcase}>
              <BrailleCell
                pattern={displayedDots}
                size={26}
                activeColor={Colors.purple}
                inactiveColor="#E6E1EE"
              />
            </View>

            {isNumbersModule && (
              <View style={styles.numberSequenceBox}>
                <Text style={styles.numberSequenceTitle}>
                  {learnMessage(preferredLanguage, 'numberSequence')}
                </Text>
                <View style={styles.numberSequenceCells}>
                  <View
                    style={[
                      styles.numberSequenceCell,
                      numberSequenceStep === 0 && styles.numberSequenceCellActive,
                    ]}
                  >
                    <BrailleCell
                      pattern={[3, 4, 5, 6]}
                      size={15}
                      activeColor={Colors.coral}
                    />
                    <Text style={styles.numberSequenceLabel}>
                      {learnMessage(preferredLanguage, 'numberSign')}
                    </Text>
                    <Text style={styles.numberSequenceByte}>0x3C</Text>
                  </View>
                  <View
                    style={[
                      styles.numberSequenceCell,
                      numberSequenceStep === 1 && styles.numberSequenceCellActive,
                    ]}
                  >
                    <BrailleCell
                      pattern={selectedItem.braillePattern}
                      size={15}
                      activeColor={Colors.purple}
                    />
                    <Text style={styles.numberSequenceLabel}>
                      {learnMessage(preferredLanguage, 'digit', {
                        digit: selectedItem.character,
                      })}
                    </Text>
                    <Text style={styles.numberSequenceByte}>
                      {`0x${brailleDotsToByte(selectedItem.braillePattern)
                        .toString(16)
                        .toUpperCase()
                        .padStart(2, '0')}`}
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {/* Clear 6-Dot Raised vs Unraised Indicator */}
            <View style={styles.dotLegendRow}>
              {[1, 2, 3, 4, 5, 6].map((dot) => {
                const isRaised = raisedDots.includes(dot);
                const dotStyle = [
                  styles.dotLegendItem,
                  isRaised ? styles.dotLegendRaised : styles.dotLegendFlat,
                ];
                const dotTextStyle = [
                  styles.dotLegendText,
                  isRaised && styles.dotLegendTextRaised,
                ];
                if (isPrologue) {
                  return (
                    <Pressable
                      key={dot}
                      style={dotStyle}
                      onPress={() => {
                        onLearningInteraction?.();
                        setSelectedDots((previous) =>
                          previous.includes(dot)
                            ? previous.filter((value) => value !== dot)
                            : [...previous, dot].sort((a, b) => a - b),
                        );
                      }}
                      accessibilityRole="checkbox"
                      accessibilityLabel={learnMessage(preferredLanguage, 'toggleDot', {
                        dot,
                      })}
                      accessibilityState={{ checked: isRaised }}
                    >
                      <Text style={dotTextStyle}>{dot}</Text>
                    </Pressable>
                  );
                }
                return (
                  <View key={dot} style={dotStyle}>
                    <Text
                      style={[
                        dotTextStyle,
                      ]}
                    >
                      {dot}
                    </Text>
                  </View>
                );
              })}
            </View>
            {isPrologue && (
              <View style={styles.patternControls}>
                <Text style={styles.patternControlsHint}>
                  {learnMessage(preferredLanguage, 'tapDots')}
                </Text>
              </View>
            )}
            {!!patternWriteError && (
              <Text style={styles.patternWriteError}>{patternWriteError}</Text>
            )}
            <Text style={styles.dotsSummaryText}>
              {raisedDots.length > 0
                ? learnMessage(preferredLanguage, 'raisedDots', {
                    dots: raisedDots.join(', '),
                  })
                : learnMessage(preferredLanguage, 'flatCell')}
            </Text>

            {/* Explanation / Pronunciation / Learning Hint */}
            <Text style={styles.explanationText}>
              {selectedItem.explanation ||
                `Braille pattern for ${selectedItem.character}`}
            </Text>

            {/* Prologue Guided Tactile Steps */}
            {selectedItem.guidanceSteps &&
              selectedItem.guidanceSteps.length > 0 && (
                <View style={styles.guidanceBox}>
                  {selectedItem.guidanceSteps.map((step, idx) => (
                    <View key={idx} style={styles.guidanceRow}>
                      <View style={styles.guidanceStepNum}>
                        <Text style={styles.guidanceStepNumText}>
                          {idx + 1}
                        </Text>
                      </View>
                      <Text style={styles.guidanceStepText}>{step}</Text>
                    </View>
                  ))}
                </View>
              )}

            {/* Hardware protocol scope notice when connected on non-A-Z item */}
            {bleStatus === 'connected' &&
              !selectedItem.supportsBle &&
              !isPrologue &&
              !isNumbersModule && (
              <View style={styles.blePausedNotice}>
                <Text style={styles.blePausedText}>
                  {learnMessage(preferredLanguage, 'hardwarePaused')}
                </Text>
              </View>
            )}


            {!!hardwareCommandFeedback && (
              <View style={styles.feedbackBadge}>
                <Text style={styles.feedbackBadgeText}>
                  {hardwareCommandFeedback}
                </Text>
              </View>
            )}

            {/* Primary Previous / Repeat / Next Controls */}
            <View style={styles.primaryControlsRow}>
              <Pressable
                style={[
                  styles.navBtn,
                  safeIndex === 0 && styles.navBtnDisabled,
                ]}
                onPress={handlePrevChar}
                disabled={safeIndex === 0}
                accessibilityRole="button"
                accessibilityLabel={learnMessage(preferredLanguage, 'previousItem')}
              >
                <Image source={actionIcons.back} style={styles.controlIcon} resizeMode="contain" />
                <Text style={styles.navBtnText}>
                  {learnMessage(preferredLanguage, 'previous')}
                </Text>
              </Pressable>

              <Pressable
                style={styles.repeatBtn}
                onPress={handleRepeat}
                accessibilityRole="button"
                accessibilityLabel={learnMessage(preferredLanguage, 'repeatItem')}
              >
                <Image source={actionIcons.repeat} style={styles.controlIcon} resizeMode="contain" />
                <Text style={styles.repeatBtnText}>
                  {learnMessage(preferredLanguage, 'repeat')}
                </Text>
              </Pressable>

              <Pressable
                style={styles.nextBtn}
                onPress={handleNextChar}
                accessibilityRole="button"
                accessibilityLabel={learnMessage(
                  preferredLanguage,
                  isLastItem ? 'finishModule' : 'nextItem',
                )}
              >
                <Image source={actionIcons.next} style={styles.controlIcon} resizeMode="contain" />
                <Text style={styles.nextBtnText}>
                  {isLastItem
                    ? isAlphabetsModule
                      ? learnMessage(preferredLanguage, 'finish')
                      : learnMessage(preferredLanguage, 'complete')
                    : learnMessage(preferredLanguage, 'next')}
                </Text>
              </Pressable>
            </View>

            {isAlphabetsModule && !isLastItem && (
              <Text style={styles.checkpointHintText}>
                {learnMessage(preferredLanguage, 'checkpointHint')}
              </Text>
            )}

            <Pressable
              style={styles.manualToggleLink}
              onPress={() => onToggleItemComplete(selectedItem.id)}
            >
              <Text style={styles.manualToggleLinkText}>
                {learnMessage(
                  preferredLanguage,
                  isItemLearnt ? 'markNotLearnt' : 'markLearnt',
                )}
              </Text>
            </Pressable>
          </View>

          {/* Compact Item Sequence Overview */}
          <Text style={styles.sequenceHeading}>
            {learnMessage(preferredLanguage, 'allItems', { module: module.title })}
          </Text>
          <View style={styles.sequenceGrid}>
            {items.map((item, idx) => {
              const isSelected = idx === safeIndex;
              const isDone = completedItems.includes(item.id);
              const unicodeSymbol = brailleDotsToUnicode(item.braillePattern);

              return (
                <Pressable
                  key={`${item.id}_${idx}`}
                  onPress={() => onSelectIndex(idx)}
                  style={[
                    styles.sequenceChip,
                    isSelected && styles.sequenceChipSelected,
                    isDone && !isSelected && styles.sequenceChipDone,
                  ]}
                >
                  <Text
                    style={[
                      styles.sequenceChipChar,
                      isSelected && styles.sequenceChipCharSelected,
                    ]}
                    numberOfLines={1}
                  >
                    {item.character}
                  </Text>
                  <Text style={styles.sequenceChipBraille}>
                    {unicodeSymbol}
                  </Text>
                  {isDone && (
                    <View style={styles.sequenceDoneBadge}>
                      <Text style={styles.sequenceDoneBadgeText}></Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </>
      )}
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
  backBtn: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  backBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.ink,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  moduleTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.ink,
  },
  moduleTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  moduleHeaderIcon: {
    width: 30,
    height: 30,
  },
  itemCounter: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.muted,
    marginTop: 1,
  },
  bleCompactPill: {
    backgroundColor: '#F3EFEA',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  bleCompactPillConnected: {
    backgroundColor: Colors.mint,
    borderColor: Colors.green,
  },
  bleCompactText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.muted,
  },
  bleCompactTextConnected: {
    color: Colors.green,
  },
  progressSection: {
    marginBottom: 14,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EDE8E1',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  verifyingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: Colors.purpleLight,
    borderRadius: 10,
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
    padding: 14,
    alignItems: 'center',
    marginBottom: 12,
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
  completedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.mint,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.green,
    marginBottom: 14,
  },
  completedBannerEmoji: {
    fontSize: 26,
  },
  completedBannerCopy: {
    flex: 1,
  },
  completedBannerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.green,
  },
  completedBannerText: {
    fontSize: 11,
    color: Colors.ink,
    marginTop: 2,
  },
  completedBannerBtn: {
    backgroundColor: Colors.green,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  completedBannerBtnText: {
    color: Colors.white,
    fontSize: 11,
    fontWeight: '800',
  },
  emptyCard: {
    backgroundColor: Colors.card,
    borderRadius: 22,
    padding: 26,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 8,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.ink,
    textAlign: 'center',
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 13,
    color: Colors.muted,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 18,
  },
  emptyActions: {
    flexDirection: 'row',
    gap: 10,
  },
  refreshBtn: {
    backgroundColor: Colors.purple,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  refreshBtnText: {
    color: Colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
  backToGridBtn: {
    backgroundColor: '#F3EFEA',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  backToGridBtnText: {
    color: Colors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  learningCard: {
    backgroundColor: Colors.card,
    borderRadius: 24,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#30334A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
    marginBottom: 18,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: 10,
    gap: 8,
  },
  learntStatusBadge: {
    backgroundColor: '#F3EFEA',
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  learntStatusBadgeDone: {
    backgroundColor: Colors.mint,
  },
  learntStatusText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.muted,
  },
  learntStatusTextDone: {
    color: Colors.green,
  },
  topRightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  voiceLangPill: {
    backgroundColor: '#F3EFEA',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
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
    paddingVertical: 4,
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
  itemSubtitle: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.purple,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
    textAlign: 'center',
  },
  heroCharacter: {
    fontSize: 54,
    fontWeight: '800',
    color: Colors.ink,
    textAlign: 'center',
  },
  heroCharacterWord: {
    fontSize: 30,
    marginVertical: 4,
  },
  brailleShowcase: {
    backgroundColor: '#FAF8FC',
    borderRadius: 20,
    paddingVertical: 20,
    paddingHorizontal: 32,
    borderWidth: 1,
    borderColor: '#ECE7F5',
    marginVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotLegendRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 6,
  },
  dotLegendItem: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  dotLegendRaised: {
    backgroundColor: Colors.purpleLight,
    borderColor: Colors.purple,
  },
  dotLegendFlat: {
    backgroundColor: '#F6F3F8',
    borderColor: 'transparent',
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
  dotsSummaryText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.purple,
    marginBottom: 10,
  },
  numberSequenceBox: {
    width: '100%',
    backgroundColor: '#F8F6FF',
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.purpleLight,
  },
  numberSequenceTitle: {
    color: Colors.ink,
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 10,
  },
  numberSequenceCells: {
    flexDirection: 'row',
    gap: 8,
  },
  numberSequenceCell: {
    flex: 1,
    minHeight: 92,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 10,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  numberSequenceCellActive: {
    borderColor: Colors.coral,
    borderWidth: 2,
  },
  numberSequenceLabel: {
    color: Colors.ink,
    fontSize: 10,
    fontWeight: '700',
  },
  numberSequenceByte: {
    color: Colors.muted,
    fontSize: 10,
  },
  patternSendButton: {
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: Colors.purple,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    paddingHorizontal: 10,
  },
  patternSendDisabled: {
    opacity: 0.45,
  },
  patternSendText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '800',
  },
  sequenceHint: {
    color: Colors.muted,
    fontSize: 10,
    lineHeight: 14,
    textAlign: 'center',
    marginTop: 7,
  },
  patternControls: {
    width: '100%',
    marginBottom: 10,
  },
  patternControlsHint: {
    color: Colors.muted,
    fontSize: 11,
    textAlign: 'center',
  },
  patternWriteError: {
    color: Colors.danger,
    fontSize: 11,
    textAlign: 'center',
    marginBottom: 10,
  },
  explanationText: {
    fontSize: 13,
    color: Colors.muted,
    textAlign: 'center',
    lineHeight: 19,
    paddingHorizontal: 8,
    marginBottom: 14,
  },
  guidanceBox: {
    width: '100%',
    backgroundColor: '#FFFBF2',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.yellowLight,
    gap: 8,
    marginBottom: 14,
  },
  guidanceRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  guidanceStepNum: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.yellowLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guidanceStepNumText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.yellow,
  },
  guidanceStepText: {
    flex: 1,
    fontSize: 12,
    color: Colors.ink,
    lineHeight: 17,
  },
  blePausedNotice: {
    backgroundColor: Colors.yellowLight,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 12,
    width: '100%',
  },
  blePausedText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#8D6400',
    textAlign: 'center',
  },
  voiceToolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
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
    fontSize: 13,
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
    marginBottom: 8,
  },
  primaryControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    width: '100%',
    marginTop: 4,
  },
  navBtn: {
    flex: 1,
    backgroundColor: '#ECE7E1',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  navBtnDisabled: {
    opacity: 0.4,
  },
  controlIcon: {
    width: 18,
    height: 18,
  },
  navBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.ink,
  },
  repeatBtn: {
    flex: 1,
    backgroundColor: Colors.blueLight,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.blue,
  },
  repeatBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.blue,
  },
  nextBtn: {
    flex: 1,
    backgroundColor: Colors.coral,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  nextBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.white,
  },
  checkpointHintText: {
    fontSize: 11,
    color: Colors.muted,
    textAlign: 'center',
    marginTop: 10,
  },
  manualToggleLink: {
    marginTop: 10,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  manualToggleLinkText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.purple,
  },
  sequenceHeading: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.ink,
    marginBottom: 10,
  },
  sequenceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  sequenceChip: {
    minWidth: '17%',
    flexGrow: 1,
    backgroundColor: Colors.card,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.border,
    position: 'relative',
  },
  sequenceChipSelected: {
    borderColor: Colors.purple,
    backgroundColor: Colors.purpleLight,
  },
  sequenceChipDone: {
    backgroundColor: '#F3FBF7',
    borderColor: '#BBE6D0',
  },
  sequenceChipChar: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.ink,
  },
  sequenceChipCharSelected: {
    color: Colors.purple,
  },
  sequenceChipBraille: {
    fontSize: 14,
    color: Colors.purple,
    marginTop: 2,
  },
  sequenceDoneBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: Colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sequenceDoneBadgeText: {
    color: Colors.white,
    fontSize: 9,
    fontWeight: '800',
  },
});
