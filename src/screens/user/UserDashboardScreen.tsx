import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SectionTitle } from '../../components/SectionTitle';
import { Colors, brailleDotsToUnicode } from '../../constants/theme';
import { moduleIcons } from '../../assets/icons';
import type {
  LearningDashboard,
  LearningModuleId,
  Lesson,
  LessonCategory,
  LessonItem,
  UserTab,
} from '../../types';
import type { ImageSourcePropType } from 'react-native';

export type UserDashboardScreenProps = {
  lessons: Lesson[];
  completedCount: number;
  dashboard: LearningDashboard | null;
  dashboardError: string;
  onNavigateTab: (tab: UserTab) => void;
  onSelectCharacter?: (char: string) => void;
  onSelectLessonId?: (id: string) => void;
};

const CATEGORIES: {
  category: LessonCategory | null;
  moduleId: LearningModuleId;
  title: string;
  subtitle: string;
  icon: ImageSourcePropType;
  color: string;
}[] = [
  {
    category: 'Letters',
    moduleId: 'alphabets',
    title: 'Meet the Letters',
    subtitle: 'Learn A to Z',
    icon: moduleIcons.alphabets,
    color: Colors.purpleLight,
  },
  {
    category: 'Numbers',
    moduleId: 'numbers',
    title: 'Number Explorer',
    subtitle: 'Discover 0 to 9',
    icon: moduleIcons.numbers,
    color: Colors.blueLight,
  },
  {
    category: 'Words',
    moduleId: 'small_words',
    title: 'Little Words',
    subtitle: 'Read your first words',
    icon: moduleIcons.smallWords,
    color: Colors.mint,
  },
  {
    category: null,
    moduleId: 'prologue',
    title: 'Prologue',
    subtitle: 'Get to know the Braille cell',
    icon: moduleIcons.prologue,
    color: Colors.yellowLight,
  },
];

export function UserDashboardScreen({
  lessons,
  completedCount,
  dashboard,
  dashboardError,
  onNavigateTab,
  onSelectCharacter,
  onSelectLessonId,
}: UserDashboardScreenProps) {
  // Extract all characters from published lessons
  const allItems: LessonItem[] = lessons.flatMap((l) => l.content ?? []);
  const recentItems = allItems.slice(0, 4);

  // First item for today's mini goal
  const firstItem = allItems[0];
  const goalChar = firstItem?.character || 'A';
  const goalPercentage = dashboard?.goalCompletionPercentage ?? 0;
  const minutesLearned = dashboard
    ? Math.floor(dashboard.todayLearningSeconds / 60)
    : null;

  return (
    <>
      {/* Welcome Hero Card */}
      <View style={styles.welcomeCard}>
        <View style={styles.welcomeCopy}>
          <Text style={styles.welcomeEyebrow}>YOUR LEARNING ADVENTURE</Text>
          <Text style={styles.welcomeTitle}>Hello, little star! </Text>
          <Text style={styles.welcomeDescription}>
            Every dot you learn brings a new discovery.
          </Text>

          <Pressable
            style={styles.primaryButton}
            onPress={() => onNavigateTab('Learn')}
          >
            <Text style={styles.primaryButtonText}>Let's learn!</Text>
            <Text style={styles.buttonArrow}> →</Text>
          </Pressable>
        </View>

        <View style={styles.mascotWrap}>
          <View style={styles.mascotCircle}>
            <Text style={styles.mascotEmoji}>🦊</Text>
          </View>
          <View style={styles.mascotSparkle}>
            <Text></Text>
          </View>
        </View>

        <View style={styles.welcomeDecorationOne} />
        <View style={styles.welcomeDecorationTwo} />
      </View>

      {/* Stats Row */}
      <View style={styles.statsRow}>
        <View style={[styles.statCard, { backgroundColor: Colors.purpleLight }]}>
          <Text style={styles.statEmoji}>⏱️</Text>
          <Text style={styles.statNumber}>
            {minutesLearned === null ? '—' : minutesLearned}
          </Text>
          <Text style={styles.statLabel}>Minutes today</Text>
        </View>

        <View style={[styles.statCard, { backgroundColor: Colors.mint }]}>
          <Text style={styles.statEmoji}>📖</Text>
          <Text style={styles.statNumber}>{completedCount}</Text>
          <Text style={styles.statLabel}>Items learned</Text>
        </View>

        <View style={[styles.statCard, { backgroundColor: Colors.yellowLight }]}>
          <Text style={styles.statEmoji}>🎯</Text>
          <Text style={styles.statNumber}>
            {dashboard ? `${dashboard.goalCompletionPercentage}%` : '—'}
          </Text>
          <Text style={styles.statLabel}>Goal today</Text>
        </View>
      </View>

      {!!dashboardError && (
        <View style={styles.dashboardError}>
          <Text style={styles.dashboardErrorText}>
            Dashboard statistics are unavailable: {dashboardError}
          </Text>
        </View>
      )}

      {/* Daily Goal */}
      <SectionTitle
        title="Your daily adventure"
        action="See lessons"
        onAction={() => onNavigateTab('Learn')}
      />

      <View style={styles.goalCard}>
        <View style={styles.goalIcon}>
          <Text style={styles.goalEmoji}>🎯</Text>
        </View>

        <View style={styles.goalContent}>
          <Text style={styles.goalEyebrow}>TODAY'S LEARNING GOAL</Text>
          <Text style={styles.goalTitle}>
            {minutesLearned === null
              ? 'Learning time unavailable'
              : `${minutesLearned} of ${dashboard?.dailyGoalMinutes ?? '—'} minutes`}
          </Text>
          <Text style={styles.goalDescription}>
            {dashboard?.goalCompletionPercentage === 100
              ? 'Amazing! You completed today’s goal.'
              : `${dashboard?.remainingMinutes ?? '—'} minutes remaining. Try a short lesson.`}
          </Text>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${goalPercentage}%` },
              ]}
            />
          </View>
        </View>

        <Pressable
          style={styles.goalAction}
          onPress={() => onNavigateTab('Learn')}
          accessibilityRole="button"
          accessibilityLabel={`Start learning${goalChar ? `, next item ${goalChar}` : ''}`}
        >
          <Text style={styles.goalActionText}>→</Text>
        </Pressable>
      </View>

      {/* Adventure Categories */}
      <SectionTitle
        title="Choose your adventure"
        action="View all"
        onAction={() => onNavigateTab('Learn')}
      />

      <View style={styles.lessonGrid}>
        {CATEGORIES.map((catItem) => {
          // Count published lessons matching this category
          const matchingLessons = catItem.category
            ? lessons.filter((l) => l.category === catItem.category)
            : [];
          const moduleStatus = dashboard?.learningProgress.modules.find(
            (status) => status.id === catItem.moduleId,
          );
          const progressText = moduleStatus
            ? !moduleStatus.unlocked
              ? 'Locked until Prologue is complete'
              : moduleStatus.completed
                ? 'Module completed'
                : matchingLessons.length > 0
                  ? `${matchingLessons.length} ${
                      matchingLessons.length === 1 ? 'lesson' : 'lessons'
                    } ready`
                  : 'Ready to explore'
            : dashboard
              ? 'Progress unavailable'
              : 'Loading progress';

          return (
            <Pressable
              key={catItem.title}
              style={[styles.lessonCard, { backgroundColor: catItem.color }]}
              disabled={moduleStatus ? !moduleStatus.unlocked : false}
              onPress={() => {
                if (matchingLessons.length > 0) {
                  onSelectLessonId?.(matchingLessons[0]._id);
                }
                onNavigateTab('Learn');
              }}
            >
              <Image source={catItem.icon} style={styles.lessonEmoji} resizeMode="contain" />
              <Text style={styles.lessonTitle}>{catItem.title}</Text>
              <Text style={styles.lessonSubtitle}>{catItem.subtitle}</Text>
              <View style={styles.lessonBottom}>
                <Text style={styles.lessonProgress}>{progressText}</Text>
                <Text style={styles.lessonArrow}>↗</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* Recent Characters from Backend Lessons */}
      {recentItems.length > 0 && (
        <>
          <SectionTitle title="Your curriculum characters" />
          <View style={styles.lettersCard}>
            <Text style={styles.cardDescription}>
              Tap a character to practise its Braille pattern.
            </Text>

            <View style={styles.lettersRow}>
              {recentItems.map((item, idx) => {
                const bgColors = [
                  Colors.coralLight,
                  Colors.purpleLight,
                  Colors.blueLight,
                  Colors.mint,
                ];
                const cardBg = bgColors[idx % bgColors.length];
                const unicode = brailleDotsToUnicode(item.braillePattern);

                return (
                  <Pressable
                    key={`${item.character}_${idx}`}
                    onPress={() => {
                      onSelectCharacter?.(item.character);
                      onNavigateTab('Learn');
                    }}
                    style={[styles.letterChip, { backgroundColor: cardBg }]}
                  >
                    <Text style={styles.letterChipText}>{item.character}</Text>
                    <Text style={styles.letterBraille}>{unicode}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </>
      )}

      {/* Encouragement Card */}
      <View style={styles.encouragementCard}>
        <Text style={styles.encouragementEmoji}></Text>
        <View style={styles.encouragementCopy}>
          <Text style={styles.encouragementTitle}>You're doing great!</Text>
          <Text style={styles.encouragementText}>
            Small steps lead to wonderful discoveries.
          </Text>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: Colors.purpleLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandIconText: {
    fontSize: 24,
    color: Colors.purple,
  },
  brandName: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.ink,
  },
  brandTagline: {
    fontSize: 12,
    color: Colors.muted,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFE9E4',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  streakEmoji: {
    fontSize: 16,
  },
  streakText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.coral,
  },
  welcomeCard: {
    backgroundColor: '#FFF4EC',
    borderRadius: 24,
    padding: 22,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#FFE2D1',
    marginBottom: 20,
  },
  welcomeCopy: {
    flex: 1,
    zIndex: 2,
  },
  welcomeEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.coral,
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  welcomeTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.ink,
    marginBottom: 4,
  },
  welcomeDescription: {
    fontSize: 13,
    color: Colors.muted,
    lineHeight: 18,
    marginBottom: 16,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: Colors.coral,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },
  buttonArrow: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  mascotWrap: {
    marginLeft: 10,
    position: 'relative',
  },
  mascotCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mascotEmoji: {
    fontSize: 44,
  },
  mascotSparkle: {
    position: 'absolute',
    top: -6,
    right: -4,
  },
  welcomeDecorationOne: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255, 128, 109, 0.08)',
    bottom: -20,
    right: 60,
  },
  welcomeDecorationTwo: {
    position: 'absolute',
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(120, 101, 200, 0.08)',
    top: -10,
    left: 100,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
  },
  statEmoji: {
    fontSize: 20,
    marginBottom: 4,
  },
  statNumber: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.ink,
  },
  statLabel: {
    fontSize: 11,
    color: Colors.muted,
    fontWeight: '600',
    marginTop: 2,
    textAlign: 'center',
  },
  goalCard: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  goalIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: Colors.yellowLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalEmoji: {
    fontSize: 22,
  },
  goalContent: {
    flex: 1,
  },
  goalEyebrow: {
    fontSize: 9,
    fontWeight: '800',
    color: Colors.yellow,
    letterSpacing: 0.5,
  },
  goalTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.ink,
    marginTop: 2,
  },
  goalDescription: {
    fontSize: 11,
    color: Colors.muted,
    marginTop: 2,
  },
  progressTrack: {
    height: 6,
    backgroundColor: '#F3EFEA',
    borderRadius: 3,
    marginTop: 8,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.green,
    borderRadius: 3,
  },
  progressFillDone: {
    width: '100%',
  },
  progressFillPending: {
    width: '60%',
  },
  goalAction: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.purpleLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalActionDone: {
    backgroundColor: Colors.mint,
  },
  goalActionText: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.ink,
  },
  lessonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  lessonCard: {
    flex: 1,
    minWidth: '45%',
    borderRadius: 18,
    padding: 14,
  },
  lessonEmoji: {
    width: 42,
    height: 42,
    marginBottom: 6,
  },
  lessonTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.ink,
  },
  lessonSubtitle: {
    fontSize: 11,
    color: Colors.muted,
    marginTop: 2,
  },
  lessonBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
  },
  lessonProgress: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.ink,
  },
  lessonArrow: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.ink,
  },
  lettersCard: {
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 16,
  },
  cardDescription: {
    fontSize: 12,
    color: Colors.muted,
    marginBottom: 12,
  },
  lettersRow: {
    flexDirection: 'row',
    gap: 10,
  },
  letterChip: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  letterChipText: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.ink,
  },
  letterBraille: {
    fontSize: 14,
    color: Colors.purple,
    marginTop: 2,
  },
  encouragementCard: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  encouragementEmoji: {
    fontSize: 28,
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
  },
  dashboardError: {
    backgroundColor: Colors.dangerLight,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  dashboardErrorText: {
    color: Colors.danger,
    fontSize: 12,
    lineHeight: 17,
  },
});
