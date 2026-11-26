import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import {
  createTest,
  getAdminTests,
  publishTest,
  updateTest,
} from '../../api';
import { BrailleCell } from '../../components/BrailleCell';
import { Colors } from '../../constants/theme';
import type { TestItem, TestQuestion } from '../../types';

// ─── Types ────────────────────────────────────────────────────────────────────

type QuestionDraft = {
  _id?: string;
  prompt: string;
  questionType: 'letter' | 'number';
  braillePattern: number[][];
  options: Array<{ label: string }>;
  correctAnswer: string;
  marks: number;
  explanation: string;
  // UI only: dots for current cell being edited
  _cellDots: number[];
};

const emptyQuestion = (): QuestionDraft => ({
  prompt: 'Which character does this Braille pattern represent?',
  questionType: 'letter',
  braillePattern: [],
  options: [{ label: '' }, { label: '' }, { label: '' }, { label: '' }],
  correctAnswer: '',
  marks: 1,
  explanation: '',
  _cellDots: [],
});

// ─── Props ────────────────────────────────────────────────────────────────────

export type AdminTestsScreenProps = Record<string, never>;

// ─── Main Component ───────────────────────────────────────────────────────────

export function AdminTestsScreen(_props: AdminTestsScreenProps) {
  const [tests, setTests] = useState<TestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Form modal state
  const [formVisible, setFormVisible] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingTest, setEditingTest] = useState<TestItem | null>(null);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState<'English' | 'Hindi'>('English');
  const [category, setCategory] = useState<'Letters' | 'Numbers' | 'Combined'>('Letters');
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Beginner');
  const [questions, setQuestions] = useState<QuestionDraft[]>([emptyQuestion()]);
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);
  const [formError, setFormError] = useState('');

  // ─── Data fetch ─────────────────────────────────────────────────────────────

  const fetchTests = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await getAdminTests();
      setTests(res.tests ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load tests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTests();
  }, [fetchTests]);

  // ─── Form helpers ────────────────────────────────────────────────────────────

  function resetForm() {
    setTitle('');
    setDescription('');
    setLanguage('English');
    setCategory('Letters');
    setDifficulty('Beginner');
    setQuestions([emptyQuestion()]);
    setActiveQuestionIndex(0);
    setFormError('');
  }

  function populateFormFromTest(test: TestItem) {
    setTitle(test.title ?? '');
    setDescription(test.description ?? '');
    setLanguage(test.language ?? 'English');
    setCategory(test.category ?? 'Letters');
    setDifficulty(test.difficulty ?? 'Beginner');

    const qs: QuestionDraft[] = (test.questions ?? []).map((q: TestQuestion) => ({
      _id: q._id,
      prompt: q.prompt ?? '',
      questionType: q.questionType ?? 'letter',
      braillePattern: Array.isArray(q.braillePattern) ? q.braillePattern : [],
      options: q.options?.map((o) => ({ label: o.label })) ?? [
        { label: '' }, { label: '' }, { label: '' }, { label: '' },
      ],
      correctAnswer: '',
      marks: q.marks ?? 1,
      explanation: q.explanation ?? '',
      _cellDots: [],
    }));
    setQuestions(qs.length > 0 ? qs : [emptyQuestion()]);
    setActiveQuestionIndex(0);
    setFormError('');
  }

  // ─── Open / Close ────────────────────────────────────────────────────────────

  const handleOpenCreate = () => {
    resetForm();
    setFormMode('create');
    setEditingTest(null);
    setFormVisible(true);
  };

  const handleOpenEdit = (test: TestItem) => {
    setFormMode('edit');
    setEditingTest(test);
    populateFormFromTest(test);
    setFormVisible(true);
  };

  const handleCloseForm = () => {
    setFormVisible(false);
    setFormError('');
  };

  // ─── Question editing ────────────────────────────────────────────────────────

  function updateQuestion(index: number, patch: Partial<QuestionDraft>) {
    setQuestions((prev) => prev.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  }

  function toggleDotForQuestion(qIdx: number, dot: number) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const newDots = q._cellDots.includes(dot)
          ? q._cellDots.filter((d) => d !== dot)
          : [...q._cellDots, dot].sort((a, b) => a - b);
        return { ...q, _cellDots: newDots };
      }),
    );
  }

  function commitCellForQuestion(qIdx: number) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        if (q._cellDots.length === 0) return q;
        return {
          ...q,
          braillePattern: [...q.braillePattern, q._cellDots],
          _cellDots: [],
        };
      }),
    );
  }

  function removeLastCellForQuestion(qIdx: number) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx || q.braillePattern.length === 0) return q;
        return { ...q, braillePattern: q.braillePattern.slice(0, -1) };
      }),
    );
  }

  function updateOption(qIdx: number, optIdx: number, label: string) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const opts = q.options.map((o, j) => (j === optIdx ? { label } : o));
        return { ...q, options: opts };
      }),
    );
  }

  function addOption(qIdx: number) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx || q.options.length >= 6) return q;
        return { ...q, options: [...q.options, { label: '' }] };
      }),
    );
  }

  function removeOption(qIdx: number, optIdx: number) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx || q.options.length <= 2) return q;
        return { ...q, options: q.options.filter((_, j) => j !== optIdx) };
      }),
    );
  }

  function addQuestion() {
    const newQ = emptyQuestion();
    newQ.questionType = category === 'Numbers' ? 'number' : 'letter';
    setQuestions((prev) => [...prev, newQ]);
    setActiveQuestionIndex(questions.length);
  }

  function removeQuestion(index: number) {
    if (questions.length <= 1) return;
    const next = questions.filter((_, i) => i !== index);
    setQuestions(next);
    setActiveQuestionIndex(Math.min(index, next.length - 1));
  }

  // ─── Save ────────────────────────────────────────────────────────────────────

  const handleSave = async () => {
    setFormError('');
    if (!title.trim()) { setFormError('Please enter a test title.'); return; }

    // Validate questions
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (q.braillePattern.length === 0) {
        setFormError(`Question ${i + 1}: Please add at least one Braille cell.`);
        setActiveQuestionIndex(i);
        return;
      }
      const filledOptions = q.options.filter((o) => o.label.trim());
      if (filledOptions.length < 2) {
        setFormError(`Question ${i + 1}: Please provide at least 2 answer options.`);
        setActiveQuestionIndex(i);
        return;
      }
      if (!q.correctAnswer.trim()) {
        setFormError(`Question ${i + 1}: Please set the correct answer.`);
        setActiveQuestionIndex(i);
        return;
      }
      const matchedOpt = filledOptions.find(
        (o) => o.label.trim().toUpperCase() === q.correctAnswer.trim().toUpperCase(),
      );
      if (!matchedOpt) {
        setFormError(`Question ${i + 1}: Correct answer must match one of the option labels.`);
        setActiveQuestionIndex(i);
        return;
      }
    }

    const payload = {
      title: title.trim(),
      description: description.trim(),
      language,
      category,
      difficulty,
      questions: questions.map((q) => ({
        prompt: q.prompt.trim() || 'Which character does this Braille pattern represent?',
        questionType: q.questionType,
        braillePattern: q.braillePattern,
        options: q.options.filter((o) => o.label.trim()).map((o) => ({ label: o.label.trim() })),
        correctAnswer: q.correctAnswer.trim(),
        marks: q.marks,
        explanation: q.explanation.trim(),
      })),
    };

    setSaving(true);
    try {
      if (formMode === 'edit' && editingTest) {
        const res = await updateTest(editingTest._id, payload);
        setTests((prev) => prev.map((t) => (t._id === editingTest._id ? res.test : t)));
        setSuccessMsg(`Test "${res.test.title}" updated successfully!`);
      } else {
        const res = await createTest(payload);
        setTests((prev) => [res.test, ...prev]);
        setSuccessMsg(`Test "${res.test.title}" created successfully!`);
      }
      setFormVisible(false);
      setTimeout(() => setSuccessMsg(''), 3500);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save test.');
    } finally {
      setSaving(false);
    }
  };

  // ─── Publish toggle ──────────────────────────────────────────────────────────

  const handlePublish = async (test: TestItem) => {
    try {
      const res = await publishTest(test._id);
      setTests((prev) => prev.map((t) => (t._id === test._id ? res.test : t)));
      setSuccessMsg(`Test "${res.test.title}" published!`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not publish test.');
    }
  };

  const handleUnpublish = async (test: TestItem) => {
    try {
      const res = await updateTest(test._id, { isPublished: false } as any);
      setTests((prev) => prev.map((t) => (t._id === test._id ? res.test : t)));
      setSuccessMsg(`Test "${res.test.title}" set to Draft.`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not unpublish test.');
    }
  };

  // ─── Render: Test List ───────────────────────────────────────────────────────

  const activeQ = questions[activeQuestionIndex] ?? questions[0];

  return (
    <>
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={styles.headerTextWrap}>
          <Text style={styles.pageTitle}>Test Management</Text>
          <Text style={styles.pageSubtitle}>
            Create, edit, publish, and organise quizzes.
          </Text>
        </View>
        <Pressable style={styles.newButton} onPress={handleOpenCreate}>
          <Text style={styles.newButtonText}>+ Add Test</Text>
        </Pressable>
      </View>

      {/* Status Messages */}
      {!!errorMsg && (
        <View style={styles.alertError}>
          <Text style={styles.alertErrorText}>{errorMsg}</Text>
        </View>
      )}
      {!!successMsg && (
        <View style={styles.alertSuccess}>
          <Text style={styles.alertSuccessText}>{successMsg}</Text>
        </View>
      )}

      {/* Test List */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.purple} />
          <Text style={styles.loadingText}>Loading tests from server...</Text>
        </View>
      ) : tests.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyIcon}>🎯</Text>
          <Text style={styles.emptyTitle}>No tests created yet</Text>
          <Text style={styles.emptySubtitle}>
            Tap "+ Add Test" to create your first Braille quiz.
          </Text>
        </View>
      ) : (
        tests.map((test) => (
          <View key={test._id} style={styles.testCard}>
            <View style={styles.rowBetween}>
              <View style={styles.testCardLeft}>
                <Text style={styles.testCardTitle}>{test.title}</Text>
                {!!test.description && (
                  <Text style={styles.testCardDesc} numberOfLines={2}>
                    {test.description}
                  </Text>
                )}
              </View>
              <View
                style={[
                  styles.statusPill,
                  {
                    backgroundColor: test.isPublished
                      ? Colors.mint
                      : Colors.yellowLight,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusPillText,
                    { color: test.isPublished ? Colors.green : Colors.yellow },
                  ]}
                >
                  {test.isPublished ? 'Published' : 'Draft'}
                </Text>
              </View>
            </View>

            <View style={styles.tagsRow}>
              <View style={styles.tag}>
                <Text style={styles.tagText}>{test.language}</Text>
              </View>
              <View style={styles.tag}>
                <Text style={styles.tagText}>{test.category}</Text>
              </View>
              <View style={styles.tag}>
                <Text style={styles.tagText}>{test.difficulty}</Text>
              </View>
              <View style={styles.tag}>
                <Text style={styles.tagText}>
                  {test.questions?.length ?? 0} Qs
                </Text>
              </View>
            </View>

            <View style={styles.cardActionsRow}>
              <Pressable
                style={styles.editBtn}
                onPress={() => handleOpenEdit(test)}
              >
                <Text style={styles.editBtnText}>✏️ Edit</Text>
              </Pressable>

              <Pressable
                style={[
                  styles.publishBtn,
                  {
                    backgroundColor: test.isPublished
                      ? Colors.yellowLight
                      : Colors.mint,
                  },
                ]}
                onPress={() =>
                  test.isPublished
                    ? Alert.alert(
                        'Unpublish Test?',
                        'Students will no longer see this test.',
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Unpublish',
                            onPress: () => handleUnpublish(test),
                          },
                        ],
                      )
                    : handlePublish(test)
                }
              >
                <Text
                  style={[
                    styles.publishBtnText,
                    {
                      color: test.isPublished ? Colors.yellow : Colors.green,
                    },
                  ]}
                >
                  {test.isPublished ? 'Unpublish' : '✓ Publish'}
                </Text>
              </Pressable>
            </View>
          </View>
        ))
      )}

      {/* ─── Create / Edit Modal ─────────────────────────────────────────────── */}
      <Modal
        visible={formVisible}
        animationType="slide"
        transparent={false}
        onRequestClose={handleCloseForm}
      >
        <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            {/* Modal header */}
            <View style={styles.modalHeader}>
              <View style={styles.flex}>
                <Text style={styles.modalTitle}>
                  {formMode === 'edit' ? 'Edit Test' : 'Create New Test'}
                </Text>
                {formMode === 'edit' && editingTest && (
                  <Text style={styles.modalSubtitle} numberOfLines={1}>
                    Updating: {editingTest.title}
                  </Text>
                )}
              </View>
              <Pressable style={styles.closeBtn} onPress={handleCloseForm}>
                <Text style={styles.closeBtnText}>✕ Close</Text>
              </Pressable>
            </View>

            <ScrollView
              style={styles.flex}
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              showsVerticalScrollIndicator={false}
            >
              {/* ── Test Metadata ──────────────────────────────────────────── */}
              <Text style={styles.sectionLabel}>TEST DETAILS</Text>

              <Text style={styles.fieldLabel}>Title *</Text>
              <TextInput
                style={styles.input}
                value={title}
                onChangeText={setTitle}
                placeholder="e.g. Letters A–E Quiz"
                placeholderTextColor={Colors.muted}
              />

              <Text style={styles.fieldLabel}>Description</Text>
              <TextInput
                style={[styles.input, styles.multilineInput]}
                value={description}
                onChangeText={setDescription}
                placeholder="Optional description for students"
                placeholderTextColor={Colors.muted}
                multiline
                numberOfLines={2}
                textAlignVertical="top"
              />

              {/* Language */}
              <Text style={styles.fieldLabel}>Language</Text>
              <View style={styles.chipRow}>
                {(['English', 'Hindi'] as const).map((l) => (
                  <Pressable
                    key={l}
                    style={[styles.chip, language === l && styles.chipActive]}
                    onPress={() => setLanguage(l)}
                  >
                    <Text style={[styles.chipText, language === l && styles.chipTextActive]}>
                      {l}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Category */}
              <Text style={styles.fieldLabel}>Category</Text>
              <View style={styles.chipRow}>
                {(['Letters', 'Numbers', 'Combined'] as const).map((c) => (
                  <Pressable
                    key={c}
                    style={[styles.chip, category === c && styles.chipActive]}
                    onPress={() => {
                      setCategory(c);
                      // Update question types if category changes
                      setQuestions((prev) =>
                        prev.map((q) => ({
                          ...q,
                          questionType: c === 'Numbers' ? 'number' : 'letter',
                        })),
                      );
                    }}
                  >
                    <Text style={[styles.chipText, category === c && styles.chipTextActive]}>
                      {c}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Difficulty */}
              <Text style={styles.fieldLabel}>Difficulty</Text>
              <View style={styles.chipRow}>
                {(['Beginner', 'Intermediate', 'Advanced'] as const).map((d) => (
                  <Pressable
                    key={d}
                    style={[styles.chip, difficulty === d && styles.chipActive]}
                    onPress={() => setDifficulty(d)}
                  >
                    <Text style={[styles.chipText, difficulty === d && styles.chipTextActive]}>
                      {d}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* ── Question Tabs ─────────────────────────────────────────── */}
              <View style={styles.divider} />
              <Text style={styles.sectionLabel}>QUESTIONS ({questions.length})</Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.questionTabsScroll}
              >
                {questions.map((_, idx) => (
                  <Pressable
                    key={idx}
                    style={[
                      styles.questionTab,
                      activeQuestionIndex === idx && styles.questionTabActive,
                    ]}
                    onPress={() => setActiveQuestionIndex(idx)}
                  >
                    <Text
                      style={[
                        styles.questionTabText,
                        activeQuestionIndex === idx && styles.questionTabTextActive,
                      ]}
                    >
                      Q{idx + 1}
                    </Text>
                  </Pressable>
                ))}
                <Pressable style={styles.addQuestionTab} onPress={addQuestion}>
                  <Text style={styles.addQuestionTabText}>+ Add Q</Text>
                </Pressable>
              </ScrollView>

              {/* ── Active Question Editor ────────────────────────────────── */}
              {activeQ && (
                <View style={styles.questionEditor}>
                  <View style={styles.qEditorHeader}>
                    <Text style={styles.qEditorTitle}>
                      Question {activeQuestionIndex + 1}
                    </Text>
                    {questions.length > 1 && (
                      <Pressable
                        style={styles.removeQBtn}
                        onPress={() => {
                          Alert.alert(
                            'Remove Question?',
                            `Remove Question ${activeQuestionIndex + 1}?`,
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Remove',
                                style: 'destructive',
                                onPress: () => removeQuestion(activeQuestionIndex),
                              },
                            ],
                          );
                        }}
                      >
                        <Text style={styles.removeQBtnText}>✕ Remove</Text>
                      </Pressable>
                    )}
                  </View>

                  {/* Prompt */}
                  <Text style={styles.fieldLabel}>Question Prompt</Text>
                  <TextInput
                    style={styles.input}
                    value={activeQ.prompt}
                    onChangeText={(t) =>
                      updateQuestion(activeQuestionIndex, { prompt: t })
                    }
                    placeholder="Which character does this Braille pattern represent?"
                    placeholderTextColor={Colors.muted}
                  />

                  {/* Braille Pattern */}
                  <Text style={styles.fieldLabel}>Braille Pattern *</Text>
                  <Text style={styles.fieldHint}>
                    Select dots for one cell, tap "Add Cell", then repeat for multi-cell patterns.
                  </Text>

                  {/* Current pattern preview */}
                  {activeQ.braillePattern.length > 0 && (
                    <View style={styles.patternPreviewRow}>
                      <BrailleCell
                        pattern={activeQ.braillePattern}
                        size={20}
                        activeColor={Colors.purple}
                      />
                      <Pressable
                        style={styles.removeLastCellBtn}
                        onPress={() => removeLastCellForQuestion(activeQuestionIndex)}
                      >
                        <Text style={styles.removeLastCellText}>Remove Last Cell</Text>
                      </Pressable>
                    </View>
                  )}

                  {/* Dot selector */}
                  <View style={styles.brailleSelectorGrid}>
                    <View style={styles.brailleCol}>
                      {[1, 2, 3].map((dot) => {
                        const sel = activeQ._cellDots.includes(dot);
                        return (
                          <Pressable
                            key={dot}
                            style={[styles.dotBtn, sel && styles.dotBtnActive]}
                            onPress={() =>
                              toggleDotForQuestion(activeQuestionIndex, dot)
                            }
                          >
                            <Text
                              style={[
                                styles.dotBtnText,
                                sel && styles.dotBtnTextActive,
                              ]}
                            >
                              {dot}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <View style={styles.brailleCol}>
                      {[4, 5, 6].map((dot) => {
                        const sel = activeQ._cellDots.includes(dot);
                        return (
                          <Pressable
                            key={dot}
                            style={[styles.dotBtn, sel && styles.dotBtnActive]}
                            onPress={() =>
                              toggleDotForQuestion(activeQuestionIndex, dot)
                            }
                          >
                            <Text
                              style={[
                                styles.dotBtnText,
                                sel && styles.dotBtnTextActive,
                              ]}
                            >
                              {dot}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <Pressable
                    style={styles.addCellBtn}
                    onPress={() => commitCellForQuestion(activeQuestionIndex)}
                    disabled={activeQ._cellDots.length === 0}
                  >
                    <Text style={styles.addCellBtnText}>
                      Add Cell (dots: {activeQ._cellDots.join(', ') || 'none selected'})
                    </Text>
                  </Pressable>

                  {/* Answer Options */}
                  <Text style={styles.fieldLabel}>Answer Options *</Text>
                  {activeQ.options.map((opt, optIdx) => (
                    <View key={optIdx} style={styles.optionRow}>
                      <TextInput
                        style={[styles.input, styles.optionInput]}
                        value={opt.label}
                        onChangeText={(t) =>
                          updateOption(activeQuestionIndex, optIdx, t)
                        }
                        placeholder={`Option ${optIdx + 1} (e.g. A)`}
                        placeholderTextColor={Colors.muted}
                        autoCapitalize="characters"
                        maxLength={30}
                      />
                      {activeQ.options.length > 2 && (
                        <Pressable
                          style={styles.removeOptBtn}
                          onPress={() => removeOption(activeQuestionIndex, optIdx)}
                        >
                          <Text style={styles.removeOptBtnText}>✕</Text>
                        </Pressable>
                      )}
                    </View>
                  ))}
                  {activeQ.options.length < 6 && (
                    <Pressable
                      style={styles.addOptBtn}
                      onPress={() => addOption(activeQuestionIndex)}
                    >
                      <Text style={styles.addOptBtnText}>+ Add Option</Text>
                    </Pressable>
                  )}

                  {/* Correct Answer */}
                  <Text style={styles.fieldLabel}>Correct Answer *</Text>
                  <Text style={styles.fieldHint}>
                    Must exactly match one of the option labels above.
                  </Text>
                  <View style={styles.chipRow}>
                    {activeQ.options
                      .filter((o) => o.label.trim())
                      .map((o) => (
                        <Pressable
                          key={o.label}
                          style={[
                            styles.chip,
                            activeQ.correctAnswer.trim().toUpperCase() ===
                              o.label.trim().toUpperCase() && styles.chipActive,
                          ]}
                          onPress={() =>
                            updateQuestion(activeQuestionIndex, {
                              correctAnswer: o.label.trim(),
                            })
                          }
                        >
                          <Text
                            style={[
                              styles.chipText,
                              activeQ.correctAnswer.trim().toUpperCase() ===
                                o.label.trim().toUpperCase() && styles.chipTextActive,
                            ]}
                          >
                            {o.label.trim()}
                          </Text>
                        </Pressable>
                      ))}
                  </View>

                  {/* Marks */}
                  <Text style={styles.fieldLabel}>Marks (1–100)</Text>
                  <TextInput
                    style={[styles.input, styles.marksInput]}
                    value={String(activeQ.marks)}
                    onChangeText={(t) => {
                      const n = parseInt(t, 10);
                      if (!isNaN(n) && n >= 1 && n <= 100) {
                        updateQuestion(activeQuestionIndex, { marks: n });
                      }
                    }}
                    keyboardType="number-pad"
                    maxLength={3}
                  />

                  {/* Explanation */}
                  <Text style={styles.fieldLabel}>Explanation (optional)</Text>
                  <TextInput
                    style={[styles.input, styles.multilineInput]}
                    value={activeQ.explanation}
                    onChangeText={(t) =>
                      updateQuestion(activeQuestionIndex, { explanation: t })
                    }
                    placeholder="Explain why the correct answer is correct"
                    placeholderTextColor={Colors.muted}
                    multiline
                    numberOfLines={2}
                    textAlignVertical="top"
                  />
                </View>
              )}

              {/* Form error */}
              {!!formError && (
                <View style={styles.alertError}>
                  <Text style={styles.alertErrorText}>{formError}</Text>
                </View>
              )}

              {/* Save button */}
              <Pressable
                style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>
                    {formMode === 'edit' ? 'Update Test' : 'Create Test'}
                  </Text>
                )}
              </Pressable>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerTextWrap: { flex: 1, marginRight: 10 },
  pageTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.ink,
  },
  pageSubtitle: {
    fontSize: 12,
    color: Colors.muted,
    marginTop: 2,
    lineHeight: 16,
  },
  newButton: {
    backgroundColor: Colors.coral,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  newButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  alertError: {
    backgroundColor: Colors.dangerLight,
    padding: 10,
    borderRadius: 10,
    marginBottom: 10,
    borderLeftWidth: 4,
    borderLeftColor: Colors.danger,
  },
  alertErrorText: {
    color: Colors.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  alertSuccess: {
    backgroundColor: Colors.mint,
    padding: 10,
    borderRadius: 10,
    marginBottom: 10,
    borderLeftWidth: 4,
    borderLeftColor: Colors.green,
  },
  alertSuccessText: {
    color: Colors.green,
    fontSize: 13,
    fontWeight: '700',
  },
  centerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: Colors.muted,
  },
  emptyCard: {
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 10,
  },
  emptyIcon: { fontSize: 40, marginBottom: 10 },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.ink,
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    color: Colors.muted,
    textAlign: 'center',
  },
  testCard: {
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  testCardLeft: { flex: 1, marginRight: 10 },
  testCardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.ink,
  },
  testCardDesc: {
    fontSize: 12,
    color: Colors.muted,
    marginTop: 3,
    lineHeight: 16,
  },
  statusPill: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginVertical: 10,
  },
  tag: {
    backgroundColor: '#F3EFEA',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tagText: { fontSize: 11, fontWeight: '600', color: Colors.ink },
  cardActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  editBtn: {
    flex: 1,
    backgroundColor: Colors.purpleLight,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  editBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.purple,
  },
  publishBtn: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  publishBtnText: { fontSize: 11, fontWeight: '700' },

  // Modal styles
  safe: { flex: 1, backgroundColor: Colors.bg },
  flex: { flex: 1 },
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
    marginLeft: 10,
  },
  closeBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.ink,
  },
  modalContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 60,
    maxWidth: 560,
    alignSelf: 'center',
    width: '100%',
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.coral,
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.ink,
    marginTop: 12,
    marginBottom: 6,
  },
  fieldHint: {
    fontSize: 12,
    color: Colors.muted,
    marginBottom: 8,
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
  multilineInput: {
    minHeight: 60,
    paddingTop: 12,
  },
  marksInput: { width: 80 },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.card,
  },
  chipActive: {
    backgroundColor: Colors.purple,
    borderColor: Colors.purple,
  },
  chipText: { fontSize: 13, fontWeight: '700', color: Colors.ink },
  chipTextActive: { color: '#FFFFFF' },
  divider: { height: 1, backgroundColor: Colors.border, marginVertical: 18 },

  // Question tabs
  questionTabsScroll: { marginBottom: 12 },
  questionTab: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    marginRight: 6,
  },
  questionTabActive: {
    backgroundColor: Colors.purple,
    borderColor: Colors.purple,
  },
  questionTabText: { fontSize: 12, fontWeight: '700', color: Colors.ink },
  questionTabTextActive: { color: '#FFFFFF' },
  addQuestionTab: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: Colors.coralLight,
    borderWidth: 1,
    borderColor: Colors.coral,
  },
  addQuestionTabText: { fontSize: 12, fontWeight: '700', color: Colors.coral },

  // Question editor
  questionEditor: {
    backgroundColor: '#FAF8FC',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.purpleLight,
    marginBottom: 12,
  },
  qEditorHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  qEditorTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.purple,
  },
  removeQBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: Colors.dangerLight,
  },
  removeQBtnText: { fontSize: 11, fontWeight: '700', color: Colors.danger },

  // Braille dot selector
  brailleSelectorGrid: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 36,
    paddingVertical: 12,
    backgroundColor: Colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 8,
  },
  brailleCol: { gap: 12 },
  dotBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EBE7F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotBtnActive: { backgroundColor: Colors.purple },
  dotBtnText: { fontSize: 15, fontWeight: '800', color: Colors.muted },
  dotBtnTextActive: { color: '#FFFFFF' },
  addCellBtn: {
    backgroundColor: Colors.purple,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
    marginBottom: 4,
  },
  addCellBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  patternPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    backgroundColor: '#FAF8FC',
    borderRadius: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  removeLastCellBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: Colors.dangerLight,
  },
  removeLastCellText: { fontSize: 11, fontWeight: '700', color: Colors.danger },

  // Options
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  optionInput: { flex: 1 },
  removeOptBtn: {
    padding: 10,
    borderRadius: 8,
    backgroundColor: Colors.dangerLight,
  },
  removeOptBtnText: { fontSize: 12, fontWeight: '800', color: Colors.danger },
  addOptBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: Colors.purpleLight,
    alignSelf: 'flex-start',
    marginBottom: 4,
  },
  addOptBtnText: { fontSize: 12, fontWeight: '700', color: Colors.purple },

  // Save
  saveBtn: {
    backgroundColor: Colors.coral,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
