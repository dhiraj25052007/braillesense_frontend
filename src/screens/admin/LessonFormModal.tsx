import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '../../constants/theme';
import type {
  CreateLessonInput,
  Lesson,
  LessonCategory,
  LessonDifficulty,
  LessonItem,
  LessonLanguage,
} from '../../types';

export type LessonFormModalProps = {
  visible: boolean;
  mode: 'create' | 'edit';
  initialLesson?: Lesson | null;
  onClose: () => void;
  onSubmit: (payload: CreateLessonInput, lessonId?: string) => Promise<void>;
  saving: boolean;
  errorMessage?: string;
};

export function LessonFormModal({
  visible,
  mode,
  initialLesson,
  onClose,
  onSubmit,
  saving,
  errorMessage,
}: LessonFormModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [titleHindi, setTitleHindi] = useState('');
  const [titleMarathi, setTitleMarathi] = useState('');
  const [descriptionHindi, setDescriptionHindi] = useState('');
  const [descriptionMarathi, setDescriptionMarathi] = useState('');
  const [language, setLanguage] = useState<LessonLanguage>('English');
  const [category, setCategory] = useState<LessonCategory>('Letters');
  const [difficulty, setDifficulty] = useState<LessonDifficulty>('Beginner');
  const [character, setCharacter] = useState('');
  const [explanation, setExplanation] = useState('');
  const [explanationHindi, setExplanationHindi] = useState('');
  const [explanationMarathi, setExplanationMarathi] = useState('');
  const [otherItemExplanations, setOtherItemExplanations] = useState<
    Array<{ english: string; hindi: string; marathi: string }>
  >([]);
  const [dots, setDots] = useState<number[]>([]);
  const [isPublished, setIsPublished] = useState(true);
  const [localError, setLocalError] = useState('');

  // Pre-populate or reset form when modal opens or initialLesson changes
  useEffect(() => {
    if (!visible) {
      setLocalError('');
      return;
    }

    if (mode === 'edit' && initialLesson) {
      setTitle(initialLesson.title ?? '');
      setDescription(initialLesson.description ?? '');
      setTitleHindi(initialLesson.translations?.hi?.title ?? '');
      setTitleMarathi(initialLesson.translations?.mr?.title ?? '');
      setDescriptionHindi(initialLesson.translations?.hi?.description ?? '');
      setDescriptionMarathi(initialLesson.translations?.mr?.description ?? '');
      setLanguage(initialLesson.language ?? 'English');
      setCategory(initialLesson.category ?? 'Letters');
      setDifficulty(initialLesson.difficulty ?? 'Beginner');
      setIsPublished(Boolean(initialLesson.isPublished));

      const firstItem = initialLesson.content?.[0];
      if (firstItem) {
        setCharacter(firstItem.character ?? '');
        setDots(Array.isArray(firstItem.braillePattern) ? [...firstItem.braillePattern] : []);
        setExplanation(firstItem.explanation ?? '');
        setExplanationHindi(firstItem.translations?.hi?.explanation ?? '');
        setExplanationMarathi(firstItem.translations?.mr?.explanation ?? '');
      } else {
        setCharacter('');
        setDots([]);
        setExplanation('');
        setExplanationHindi('');
        setExplanationMarathi('');
      }
      setOtherItemExplanations(
        (initialLesson.content?.slice(1) ?? []).map(item => ({
          english: item.explanation ?? '',
          hindi: item.translations?.hi?.explanation ?? '',
          marathi: item.translations?.mr?.explanation ?? '',
        })),
      );
      setLocalError('');
    } else {
      // Create mode: clean slate
      setTitle('');
      setDescription('');
      setTitleHindi('');
      setTitleMarathi('');
      setDescriptionHindi('');
      setDescriptionMarathi('');
      setLanguage('English');
      setCategory('Letters');
      setDifficulty('Beginner');
      setCharacter('');
      setExplanation('');
      setExplanationHindi('');
      setExplanationMarathi('');
      setOtherItemExplanations([]);
      setDots([]);
      setIsPublished(true);
      setLocalError('');
    }
  }, [visible, mode, initialLesson]);

  const toggleDot = (dotNumber: number) => {
    setDots((prev) =>
      prev.includes(dotNumber)
        ? prev.filter((d) => d !== dotNumber)
        : [...prev, dotNumber].sort((a, b) => a - b),
    );
  };

  const handleSave = async () => {
    setLocalError('');

    if (!title.trim()) {
      setLocalError('Please enter a lesson title.');
      return;
    }
    if (!character.trim()) {
      setLocalError('Please enter a character to teach (e.g. A).');
      return;
    }
    if (dots.length === 0) {
      setLocalError('Please select at least one Braille dot.');
      return;
    }

    const trimmedChar = character.trim().toUpperCase();
    const primaryItem: LessonItem = {
      character: trimmedChar,
      braillePattern: dots,
      explanation:
        explanation.trim() ||
        `Braille pattern for ${trimmedChar}`,
      translations: {
        hi: { explanation: explanationHindi.trim() },
        mr: { explanation: explanationMarathi.trim() },
      },
    };

    let combinedContent: LessonItem[] = [primaryItem];
    if (mode === 'edit' && initialLesson?.content && initialLesson.content.length > 1) {
      combinedContent = [
        primaryItem,
        ...initialLesson.content.slice(1).map((item, index) => {
          const draft = otherItemExplanations[index];
          if (!draft) return item;
          return {
            ...item,
            explanation: draft.english.trim(),
            translations: {
              ...item.translations,
              hi: { ...item.translations?.hi, explanation: draft.hindi.trim() },
              mr: { ...item.translations?.mr, explanation: draft.marathi.trim() },
            },
          };
        }),
      ];
    }

    const payload: CreateLessonInput = {
      title: title.trim(),
      description: description.trim() || `Learn ${trimmedChar}`,
      translations: {
        hi: {
          title: titleHindi.trim(),
          description: descriptionHindi.trim(),
        },
        mr: {
          title: titleMarathi.trim(),
          description: descriptionMarathi.trim(),
        },
      },
      language,
      category,
      difficulty,
      content: combinedContent,
      isPublished,
    };

    await onSubmit(payload, initialLesson?._id);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderTitleWrap}>
              <Text style={styles.modalTitle}>
                {mode === 'edit' ? 'Edit Lesson' : 'Create New Lesson'}
              </Text>
              {mode === 'edit' && initialLesson && (
                <Text style={styles.modalSubtitle} numberOfLines={1}>
                  Updating: {initialLesson.title}
                </Text>
              )}
            </View>
            <Pressable style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeBtnText}> Close</Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.modalContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.formConstrained}>
              <Text style={styles.formLabel}>Lesson Title *</Text>
              <TextInput
                style={styles.input}
                value={title}
                onChangeText={setTitle}
                placeholder="e.g. Letters: A to C"
                placeholderTextColor={Colors.muted}
                returnKeyType="next"
              />
              <TextInput
                style={[styles.input, styles.translationInput]}
                value={titleHindi}
                onChangeText={setTitleHindi}
                placeholder="Hindi lesson title (optional)"
                placeholderTextColor={Colors.muted}
              />
              <TextInput
                style={[styles.input, styles.translationInput]}
                value={titleMarathi}
                onChangeText={setTitleMarathi}
                placeholder="Marathi lesson title (optional)"
                placeholderTextColor={Colors.muted}
              />

              <Text style={styles.formLabel}>Description</Text>
              <TextInput
                style={[styles.input, styles.inputMultiline]}
                value={description}
                onChangeText={setDescription}
                placeholder="e.g. Master the first Braille letters"
                placeholderTextColor={Colors.muted}
                multiline={true}
                numberOfLines={3}
                textAlignVertical="top"
              />
              <TextInput
                style={[styles.input, styles.inputMultiline, styles.translationInput]}
                value={descriptionHindi}
                onChangeText={setDescriptionHindi}
                placeholder="Hindi lesson description (optional)"
                placeholderTextColor={Colors.muted}
                multiline
                textAlignVertical="top"
              />
              <TextInput
                style={[styles.input, styles.inputMultiline, styles.translationInput]}
                value={descriptionMarathi}
                onChangeText={setDescriptionMarathi}
                placeholder="Marathi lesson description (optional)"
                placeholderTextColor={Colors.muted}
                multiline
                textAlignVertical="top"
              />

              <Text style={styles.formLabel}>Language</Text>
              <View style={styles.segmentRow}>
                {(['English', 'Hindi', 'Marathi'] as const).map((lang) => (
                  <Pressable
                    key={lang}
                    onPress={() => setLanguage(lang)}
                    style={[
                      styles.segmentButton,
                      language === lang && styles.segmentButtonActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentButtonText,
                        language === lang && styles.segmentButtonTextActive,
                      ]}
                    >
                      {lang}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.formLabel}>Category</Text>
              <View style={styles.segmentRow}>
                {(['Letters', 'Numbers', 'Words', 'Basics'] as const).map(
                  (cat) => (
                    <Pressable
                      key={cat}
                      onPress={() => setCategory(cat)}
                      style={[
                        styles.segmentButtonSmall,
                        category === cat && styles.segmentButtonActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentButtonText,
                          category === cat && styles.segmentButtonTextActive,
                        ]}
                      >
                        {cat}
                      </Text>
                    </Pressable>
                  ),
                )}
              </View>

              <Text style={styles.formLabel}>Difficulty</Text>
              <View style={styles.segmentRow}>
                {(['Beginner', 'Intermediate', 'Advanced'] as const).map(
                  (diff) => (
                    <Pressable
                      key={diff}
                      onPress={() => setDifficulty(diff)}
                      style={[
                        styles.segmentButtonSmall,
                        difficulty === diff && styles.segmentButtonActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentButtonText,
                          difficulty === diff && styles.segmentButtonTextActive,
                        ]}
                      >
                        {diff}
                      </Text>
                    </Pressable>
                  ),
                )}
              </View>

              <View style={styles.divider} />

              <Text style={styles.sectionHeader}>Content Character & Pattern</Text>

              <Text style={styles.formLabel}>Character to Teach *</Text>
              <TextInput
                style={[styles.input, styles.inputChar]}
                value={character}
                onChangeText={(txt) => setCharacter(txt.slice(0, 5))}
                placeholder="e.g. A"
                placeholderTextColor={Colors.muted}
                autoCapitalize="characters"
                returnKeyType="next"
              />

              <Text style={styles.formLabel}>Tap 6-Dot Braille Pattern *</Text>
              <Text style={styles.formHint}>
                Tap the circles to toggle dots (Selected dots turn purple).
              </Text>

              <View style={styles.brailleSelectorGrid}>
                <View style={styles.brailleColumn}>
                  {[1, 2, 3].map((dot) => {
                    const selected = dots.includes(dot);
                    return (
                      <Pressable
                        key={dot}
                        onPress={() => toggleDot(dot)}
                        style={[
                          styles.brailleSelectDot,
                          selected && styles.brailleSelectDotActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.brailleDotNumber,
                            selected && styles.brailleDotNumberActive,
                          ]}
                        >
                          {dot}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.brailleColumn}>
                  {[4, 5, 6].map((dot) => {
                    const selected = dots.includes(dot);
                    return (
                      <Pressable
                        key={dot}
                        onPress={() => toggleDot(dot)}
                        style={[
                          styles.brailleSelectDot,
                          selected && styles.brailleSelectDotActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.brailleDotNumber,
                            selected && styles.brailleDotNumberActive,
                          ]}
                        >
                          {dot}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <Text style={styles.patternSummary}>
                Pattern: [{dots.length > 0 ? dots.join(', ') : 'None selected'}]
              </Text>

              <Text style={styles.formLabel}>Explanation / Guidance</Text>
              <TextInput
                style={styles.input}
                value={explanation}
                onChangeText={setExplanation}
                placeholder="e.g. Dot 1 in the top-left corner"
                placeholderTextColor={Colors.muted}
                returnKeyType="done"
              />
              <TextInput
                style={[styles.input, styles.translationInput]}
                value={explanationHindi}
                onChangeText={setExplanationHindi}
                placeholder="Hindi explanation (optional)"
                placeholderTextColor={Colors.muted}
                multiline
              />
              <TextInput
                style={[styles.input, styles.translationInput]}
                value={explanationMarathi}
                onChangeText={setExplanationMarathi}
                placeholder="Marathi explanation (optional)"
                placeholderTextColor={Colors.muted}
                multiline
              />

              {initialLesson?.content?.slice(1).map((item, index) => (
                <View key={item._id ?? `${item.character}-${index}`} style={styles.additionalItem}>
                  <Text style={styles.sectionHeader}>
                    Translations for {item.character}
                  </Text>
                  {(
                    [
                      ['English', 'english'],
                      ['Hindi', 'hindi'],
                      ['Marathi', 'marathi'],
                    ] as const
                  ).map(([label, key]) => (
                    <TextInput
                      key={key}
                      style={[styles.input, styles.translationInput]}
                      value={otherItemExplanations[index]?.[key] ?? ''}
                      onChangeText={(value) =>
                        setOtherItemExplanations((previous) =>
                          previous.map((entry, entryIndex) =>
                            entryIndex === index
                              ? { ...entry, [key]: value }
                              : entry,
                          ),
                        )
                      }
                      placeholder={`${label} explanation for ${item.character}`}
                      placeholderTextColor={Colors.muted}
                      multiline
                    />
                  ))}
                </View>
              ))}

              <View style={styles.checkboxRow}>
                <Pressable
                  onPress={() => setIsPublished(!isPublished)}
                  style={[
                    styles.checkbox,
                    isPublished && styles.checkboxActive,
                  ]}
                >
                  {isPublished && <Text style={styles.checkmark}></Text>}
                </Pressable>
                <Text style={styles.checkboxLabel}>
                  Publish immediately (make visible to learners)
                </Text>
              </View>

              {(localError || errorMessage) ? (
                <View style={styles.alertError}>
                  <Text style={styles.alertErrorText}>
                    {localError || errorMessage}
                  </Text>
                </View>
              ) : null}

              <Pressable
                style={[
                  styles.primarySubmitBtn,
                  saving && styles.buttonDisabled,
                ]}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primarySubmitBtnText}>
                    {mode === 'edit' ? 'Update Lesson' : 'Create Lesson'}
                  </Text>
                )}
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  flex: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.card,
  },
  modalHeaderTitleWrap: {
    flex: 1,
    marginRight: 10,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.ink,
  },
  modalSubtitle: {
    fontSize: 12,
    color: Colors.muted,
    marginTop: 2,
  },
  closeBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#F0EBE5',
  },
  closeBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.ink,
  },
  scroll: {
    flex: 1,
  },
  modalContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 60,
  },
  formConstrained: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  formLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.ink,
    marginTop: 12,
    marginBottom: 6,
  },
  formHint: {
    fontSize: 12,
    color: Colors.muted,
    marginBottom: 10,
  },
  input: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: Colors.ink,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  inputMultiline: {
    minHeight: 70,
    paddingTop: 12,
  },
  translationInput: {
    marginTop: 8,
  },
  additionalItem: {
    marginTop: 18,
  },
  inputChar: {
    fontSize: 18,
    fontWeight: '700',
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.card,
    alignItems: 'center',
  },
  segmentButtonSmall: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.card,
    alignItems: 'center',
  },
  segmentButtonActive: {
    backgroundColor: Colors.purple,
    borderColor: Colors.purple,
  },
  segmentButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.ink,
  },
  segmentButtonTextActive: {
    color: '#FFFFFF',
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: 18,
  },
  sectionHeader: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.ink,
    marginBottom: 4,
  },
  brailleSelectorGrid: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 36,
    paddingVertical: 12,
    backgroundColor: Colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 10,
  },
  brailleColumn: {
    gap: 12,
  },
  brailleSelectDot: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#EBE7F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brailleSelectDotActive: {
    backgroundColor: Colors.purple,
  },
  brailleDotNumber: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.muted,
  },
  brailleDotNumberActive: {
    color: '#FFFFFF',
  },
  patternSummary: {
    textAlign: 'center',
    fontSize: 13,
    color: Colors.muted,
    fontWeight: '600',
    marginBottom: 6,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 18,
    marginBottom: 6,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: Colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: Colors.purple,
    borderColor: Colors.purple,
  },
  checkmark: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  checkboxLabel: {
    fontSize: 13,
    color: Colors.ink,
    fontWeight: '600',
    flex: 1,
  },
  alertError: {
    backgroundColor: Colors.dangerLight,
    padding: 12,
    borderRadius: 10,
    marginTop: 16,
    borderLeftWidth: 4,
    borderLeftColor: Colors.danger,
  },
  alertErrorText: {
    color: Colors.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  primarySubmitBtn: {
    backgroundColor: Colors.purple,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 30,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  primarySubmitBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
