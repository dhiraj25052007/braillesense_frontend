import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { updateOnboarding } from '../api';
import { Colors } from '../constants/theme';
import type {
  DailyGoalMinutes,
  LearningExperience,
  PreferredLanguage,
  UserProfile,
} from '../types';
import { saveVoiceLanguage } from '../services/voiceService';

type OnboardingScreenProps = {
  user: UserProfile;
  childName?: string;
  editing?: boolean;
  onComplete: (user: UserProfile) => void;
  onCancel?: () => void;
};

const LANGUAGES: PreferredLanguage[] = ['English', 'Hindi', 'Marathi'];
const GOALS: DailyGoalMinutes[] = [5, 10, 15, 20, 30];
const EXPERIENCES: LearningExperience[] = [
  'beginner',
  'some familiarity',
  'knows basics',
  'learned previously',
];

export function OnboardingScreen({
  user,
  childName,
  editing = false,
  onComplete,
  onCancel,
}: OnboardingScreenProps) {
  const [step, setStep] = useState(0);
  const [language, setLanguage] = useState<PreferredLanguage>(
    user.preferredLanguage,
  );
  const [age, setAge] = useState(
    user.learnerAge === null ? '' : String(user.learnerAge),
  );
  const [dailyGoal, setDailyGoal] = useState<DailyGoalMinutes>(
    user.dailyGoalMinutes,
  );
  const [experience, setExperience] = useState<LearningExperience>(
    user.previousLearningExperience,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const saveAndContinue = async () => {
    setError('');
    const learnerAge = Number(age);
    if (step === 1 && (!Number.isInteger(learnerAge) || learnerAge < 1 || learnerAge > 18)) {
      setError('Enter a whole number between 1 and 18.');
      return;
    }

    const partialUpdates = [
      { preferredLanguage: language },
      { learnerAge },
      { dailyGoalMinutes: dailyGoal },
      { previousLearningExperience: experience },
    ][step];

    setBusy(true);
    try {
      if (step < 3) {
        await updateOnboarding(partialUpdates);
        if (step === 0) {
          await saveVoiceLanguage(language);
        }
        setStep(step + 1);
        return;
      }

      const response = await updateOnboarding({
        preferredLanguage: language,
        learnerAge,
        dailyGoalMinutes: dailyGoal,
        previousLearningExperience: experience,
        onboardingCompleted: true,
      });
      await saveVoiceLanguage(language);
      onComplete(response.user);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'Could not save your preferences. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  const title = ['Choose a language', 'Learner age', 'Daily learning goal', 'Learning experience'][step];
  const description = [
    'Choose the spoken language used for learning activities.',
    'This helps us keep lessons age-appropriate.',
    'Choose a daily goal that feels manageable.',
    'Tell us how familiar your learner is with Braille.',
  ][step];

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.content}>
          <View style={styles.topRow}>
            {editing && onCancel ? (
              <Pressable onPress={onCancel} disabled={busy} accessibilityRole="button">
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
            ) : (
              <Text style={styles.brand}>BrailleSense</Text>
            )}
            <Text style={styles.stepCount}>Step {step + 1} of 4</Text>
          </View>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${((step + 1) / 4) * 100}%` }]} />
          </View>

          <View style={styles.card}>
            <Text style={styles.eyebrow}>{editing ? 'LEARNER PREFERENCES' : 'LET’S PERSONALIZE LEARNING'}</Text>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.description}>
              {childName ? `${childName}’s learning profile. ` : ''}{description}
            </Text>

            {step === 0 && (
              <View style={styles.options}>
                {LANGUAGES.map(item => (
                  <OptionButton
                    key={item}
                    label={item}
                    selected={language === item}
                    disabled={busy}
                    onPress={() => setLanguage(item)}
                  />
                ))}
              </View>
            )}

            {step === 1 && (
              <TextInput
                style={styles.ageInput}
                value={age}
                onChangeText={setAge}
                keyboardType="number-pad"
                placeholder="Age (1–18)"
                placeholderTextColor={Colors.muted}
                accessibilityLabel="Learner age"
                editable={!busy}
              />
            )}

            {step === 2 && (
              <View style={styles.options}>
                {GOALS.map(item => (
                  <OptionButton
                    key={item}
                    label={`${item} minutes`}
                    selected={dailyGoal === item}
                    disabled={busy}
                    onPress={() => setDailyGoal(item)}
                  />
                ))}
              </View>
            )}

            {step === 3 && (
              <View style={styles.options}>
                {EXPERIENCES.map(item => (
                  <OptionButton
                    key={item}
                    label={item}
                    selected={experience === item}
                    disabled={busy}
                    onPress={() => setExperience(item)}
                  />
                ))}
              </View>
            )}

            {!!error && <Text style={styles.error}>{error}</Text>}

            <View style={styles.actions}>
              {step > 0 && (
                <Pressable
                  style={styles.backButton}
                  onPress={() => setStep(step - 1)}
                  disabled={busy}
                  accessibilityRole="button"
                >
                  <Text style={styles.backText}>Back</Text>
                </Pressable>
              )}
              <Pressable
                style={[styles.continueButton, busy && styles.disabled]}
                onPress={saveAndContinue}
                disabled={busy}
                accessibilityRole="button"
              >
                {busy ? (
                  <ActivityIndicator color={Colors.white} />
                ) : (
                  <Text style={styles.continueText}>
                    {step === 3 ? 'Finish setup' : 'Save and continue'}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function OptionButton({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.option, selected && styles.optionSelected]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
    >
      <Text style={[styles.optionText, selected && styles.optionTextSelected]}>
        {label}
      </Text>
      {selected && <Text style={styles.check}>✓</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  scrollContent: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  content: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  brand: { color: Colors.ink, fontSize: 18, fontWeight: '800' },
  cancelText: { color: Colors.purple, fontSize: 14, fontWeight: '700' },
  stepCount: { color: Colors.muted, fontSize: 12, fontWeight: '700' },
  progressTrack: {
    height: 7,
    backgroundColor: Colors.purpleLight,
    borderRadius: 4,
    marginBottom: 18,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: Colors.purple, borderRadius: 4 },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  eyebrow: { color: Colors.coral, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  title: { color: Colors.ink, fontSize: 26, fontWeight: '800', marginTop: 6 },
  description: { color: Colors.muted, fontSize: 14, lineHeight: 20, marginTop: 6, marginBottom: 18 },
  options: { gap: 10 },
  option: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.bg,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionSelected: { backgroundColor: Colors.purpleLight, borderColor: Colors.purple },
  optionText: { color: Colors.ink, fontSize: 14, fontWeight: '600', textTransform: 'capitalize' },
  optionTextSelected: { color: Colors.purple, fontWeight: '800' },
  check: { color: Colors.purple, fontSize: 17, fontWeight: '800' },
  ageInput: {
    height: 50,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    color: Colors.ink,
    fontSize: 16,
  },
  error: { color: Colors.danger, fontSize: 13, marginTop: 14 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 22 },
  backButton: {
    minHeight: 48,
    minWidth: 78,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  backText: { color: Colors.ink, fontSize: 14, fontWeight: '700' },
  continueButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: Colors.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueText: { color: Colors.white, fontSize: 14, fontWeight: '800' },
  disabled: { opacity: 0.6 },
});
