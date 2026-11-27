import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SectionTitle } from '../../components/SectionTitle';
import { Colors } from '../../constants/theme';
import type { ChildProfile, UserProfile } from '../../types';

export type ProfileScreenProps = {
  user?: UserProfile | null;
  child?: ChildProfile | null;
  completedCount: number;
  currentStreak: number | null;
  longestStreak: number | null;
  onEditPreferences: () => void;
  onLogout?: () => void;
};

export function ProfileScreen({
  user,
  child,
  completedCount,
  currentStreak,
  longestStreak,
  onEditPreferences,
  onLogout,
}: ProfileScreenProps) {
  const learnerAge = user?.learnerAge ?? child?.age;

  return (
    <>
      <Text style={styles.pageEyebrow}>YOUR OWN LITTLE WORLD</Text>
      <Text style={styles.pageTitle}>My profile 🧸</Text>

      <View style={styles.profileHero}>
        <View style={styles.profileAvatar}>
          <Text style={styles.profileAvatarText}>🦊</Text>
        </View>
        <Text style={styles.profileName}>
          {child?.name ? child.name : 'Little Learner'}
        </Text>
        <Text style={styles.profileSubtitle}>
          {user?.name ? `Parent: ${user.name}` : 'My Braille adventure'}
        </Text>
        <View style={styles.profileLevel}>
          <Text style={styles.profileLevelText}>🌟 Curious Explorer</Text>
        </View>
      </View>

      <SectionTitle title="Account and learner details" />

      <View style={styles.familyCard}>
        <View style={styles.familyRow}>
          <Text style={styles.familyLabel}>Learner Name</Text>
          <Text style={styles.familyValue}>
            {child?.name || 'Little Learner'}
          </Text>
        </View>
        {learnerAge !== undefined && learnerAge !== null ? (
          <View style={styles.familyRow}>
            <Text style={styles.familyLabel}>Learner Age</Text>
            <Text style={styles.familyValue}>
              {learnerAge} years old
            </Text>
          </View>
        ) : null}
        {(user || child) && (
          <View style={styles.familyRow}>
            <Text style={styles.familyLabel}>Preferred Language</Text>
            <Text style={styles.familyValue}>
              {user?.preferredLanguage || child?.preferredLanguage || '—'}
            </Text>
          </View>
        )}
        {user && (
          <>
            <View style={styles.familyRow}>
              <Text style={styles.familyLabel}>Daily Goal</Text>
              <Text style={styles.familyValue}>{user.dailyGoalMinutes} minutes</Text>
            </View>
            <View style={styles.familyRow}>
              <Text style={styles.familyLabel}>Prior Experience</Text>
              <Text style={styles.familyValue}>{user.previousLearningExperience}</Text>
            </View>
          </>
        )}
        <View style={styles.familyDivider} />
        <View style={styles.familyRow}>
          <Text style={styles.familyLabel}>Parent Account</Text>
          <Text style={styles.familyValue}>{user?.name || 'Parent'}</Text>
        </View>
        <Pressable
          style={styles.preferencesButton}
          onPress={onEditPreferences}
          accessibilityRole="button"
        >
          <Text style={styles.preferencesButtonText}>Edit learning preferences</Text>
        </Pressable>
        <View style={styles.familyRow}>
          <Text style={styles.familyLabel}>Email</Text>
          <Text style={styles.familyValue}>{user?.email || 'N/A'}</Text>
        </View>
        <View style={styles.familyRow}>
          <Text style={styles.familyLabel}>Account Role</Text>
          <Text
            style={[
              styles.familyValue,
              { color: Colors.purple, fontWeight: '700' },
            ]}
          >
            Parent & Learner
          </Text>
        </View>
      </View>

      <SectionTitle title="My achievements" />

      <View style={styles.achievementRow}>
        <View style={[styles.achievementIcon, { backgroundColor: Colors.yellowLight }]}>
          <Text style={styles.achievementEmoji}>⭐</Text>
        </View>
        <View style={styles.achievementCopy}>
          <Text style={styles.achievementTitle}>Star collector</Text>
          <Text style={styles.achievementDescription}>
            Earn stars by learning new characters.
          </Text>
        </View>
        <Text style={styles.achievementCount}>{completedCount * 10}</Text>
      </View>

      <View style={styles.achievementRow}>
        <View style={[styles.achievementIcon, { backgroundColor: Colors.mint }]}>
          <Text style={styles.achievementEmoji}>🔤</Text>
        </View>
        <View style={styles.achievementCopy}>
          <Text style={styles.achievementTitle}>Character explorer</Text>
          <Text style={styles.achievementDescription}>
            Braille items marked as learned.
          </Text>
        </View>
        <Text style={styles.achievementCount}>{completedCount}</Text>
      </View>

      <View style={styles.achievementRow}>
        <View style={[styles.achievementIcon, { backgroundColor: Colors.coralLight }]}>
          <Text style={styles.achievementEmoji}>🔥</Text>
        </View>
        <View style={styles.achievementCopy}>
          <Text style={styles.achievementTitle}>Learning streak</Text>
          <Text style={styles.achievementDescription}>
            Keep coming back to practise.
          </Text>
        </View>
        <Text style={styles.achievementCount}>
          {currentStreak === null ? '—' : `${currentStreak} days`}
        </Text>
      </View>
      <Text style={styles.longestStreak}>
        Longest streak: {longestStreak === null ? '—' : `${longestStreak} days`}
      </Text>

      <View style={styles.profileNote}>
        <Text style={styles.profileNoteEmoji}>💛</Text>
        <Text style={styles.profileNoteText}>
          Everyone learns at their own pace. Keep exploring and have fun!
        </Text>
      </View>

      {onLogout && (
        <Pressable style={styles.logoutButton} onPress={onLogout}>
          <Text style={styles.logoutButtonText}>Log out / Switch learner</Text>
        </Pressable>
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
    marginBottom: 16,
  },
  profileHero: {
    backgroundColor: Colors.card,
    borderRadius: 22,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 20,
  },
  profileAvatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.purpleLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  profileAvatarText: {
    fontSize: 36,
  },
  profileName: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.ink,
  },
  profileSubtitle: {
    fontSize: 13,
    color: Colors.muted,
    marginTop: 2,
    marginBottom: 10,
  },
  profileLevel: {
    backgroundColor: Colors.yellowLight,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  profileLevelText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.ink,
  },
  familyCard: {
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 20,
  },
  familyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  familyLabel: {
    fontSize: 13,
    color: Colors.muted,
    fontWeight: '600',
  },
  familyValue: {
    fontSize: 13,
    color: Colors.ink,
    fontWeight: '700',
  },
  familyDivider: {
    height: 1,
    backgroundColor: '#F5F2EF',
    marginVertical: 4,
  },
  achievementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 10,
  },
  achievementIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  achievementEmoji: {
    fontSize: 22,
  },
  achievementCopy: {
    flex: 1,
  },
  achievementTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.ink,
  },
  achievementDescription: {
    fontSize: 11,
    color: Colors.muted,
    marginTop: 2,
  },
  achievementCount: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.ink,
    marginLeft: 8,
  },
  preferencesButton: {
    backgroundColor: Colors.purpleLight,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 18,
  },
  preferencesButtonText: {
    color: Colors.purple,
    fontWeight: '800',
    fontSize: 13,
  },
  longestStreak: {
    color: Colors.muted,
    fontSize: 12,
    textAlign: 'right',
    marginTop: -4,
    marginBottom: 12,
  },
  profileNote: {
    flexDirection: 'row',
    backgroundColor: '#FFFBEF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.yellowLight,
    alignItems: 'center',
    gap: 12,
    marginTop: 10,
    marginBottom: 20,
  },
  profileNoteEmoji: {
    fontSize: 24,
  },
  profileNoteText: {
    fontSize: 13,
    color: Colors.ink,
    lineHeight: 18,
    flex: 1,
  },
  logoutButton: {
    backgroundColor: Colors.dangerLight,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 20,
  },
  logoutButtonText: {
    color: Colors.danger,
    fontWeight: '800',
    fontSize: 14,
  },
});
