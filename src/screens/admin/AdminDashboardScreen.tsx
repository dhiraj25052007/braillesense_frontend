import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Colors } from '../../constants/theme';
import type { Lesson, UserProfile } from '../../types';

export type AdminDashboardScreenProps = {
  user: UserProfile;
  lessons: Lesson[];
  loading: boolean;
  verifying: boolean;
  verifiedStatus: string | null;
  onNavigateToLessons: () => void;
  onOpenCreateLesson: () => void;
  onRefresh: () => void;
  onVerifyAccess: () => void;
};

export function AdminDashboardScreen({
  user,
  lessons,
  loading,
  verifying,
  verifiedStatus,
  onNavigateToLessons,
  onOpenCreateLesson,
  onRefresh,
  onVerifyAccess,
}: AdminDashboardScreenProps) {
  const publishedCount = lessons.filter((l) => l.isPublished).length;
  const draftCount = lessons.filter((l) => !l.isPublished).length;

  return (
    <>
      <View style={styles.adminBanner}>
        <View style={styles.bannerBadge}>
          <Text style={styles.bannerBadgeText}>ADMINISTRATOR PORTAL</Text>
        </View>
        <Text style={styles.bannerTitle}>Welcome, {user.name} 🛡️</Text>
        <Text style={styles.bannerSubtitle}>
          Manage BrailleSense lessons, monitor system connectivity, and oversee
          platform operations.
        </Text>
      </View>

      <Text style={styles.sectionHeader}>Platform Overview</Text>

      <View style={styles.statsGrid}>
        <View style={[styles.statBox, { backgroundColor: Colors.purpleLight }]}>
          <Text style={styles.statIcon}>📚</Text>
          <Text style={styles.statValue}>{lessons.length}</Text>
          <Text style={styles.statLabel}>Total Lessons</Text>
        </View>

        <View style={[styles.statBox, { backgroundColor: Colors.mint }]}>
          <Text style={styles.statIcon}>✅</Text>
          <Text style={styles.statValue}>{publishedCount}</Text>
          <Text style={styles.statLabel}>Published</Text>
        </View>

        <View style={[styles.statBox, { backgroundColor: Colors.yellowLight }]}>
          <Text style={styles.statIcon}>📝</Text>
          <Text style={styles.statValue}>{draftCount}</Text>
          <Text style={styles.statLabel}>Drafts</Text>
        </View>

        <View style={[styles.statBox, { backgroundColor: Colors.blueLight }]}>
          <Text style={styles.statIcon}>🔒</Text>
          <Text style={styles.statValue}>Active</Text>
          <Text style={styles.statLabel}>Admin Role</Text>
        </View>
      </View>

      <Text style={styles.sectionHeader}>Quick Actions</Text>

      <View style={styles.actionGrid}>
        <Pressable
          style={styles.actionCard}
          onPress={onOpenCreateLesson}
        >
          <View style={[styles.actionIconWrap, { backgroundColor: Colors.coralLight }]}>
            <Text style={styles.actionIcon}>➕</Text>
          </View>
          <Text style={styles.actionTitle}>Create Lesson</Text>
          <Text style={styles.actionDesc}>Add letters, words or numbers</Text>
        </Pressable>

        <Pressable
          style={styles.actionCard}
          onPress={onNavigateToLessons}
        >
          <View style={[styles.actionIconWrap, { backgroundColor: Colors.purpleLight }]}>
            <Text style={styles.actionIcon}>📋</Text>
          </View>
          <Text style={styles.actionTitle}>Manage Lessons</Text>
          <Text style={styles.actionDesc}>Publish, edit, or delete</Text>
        </Pressable>

        <Pressable
          style={styles.actionCard}
          onPress={onRefresh}
          disabled={loading}
        >
          <View style={[styles.actionIconWrap, { backgroundColor: Colors.mint }]}>
            <Text style={styles.actionIcon}>🔄</Text>
          </View>
          <Text style={styles.actionTitle}>Refresh Data</Text>
          <Text style={styles.actionDesc}>Sync with MongoDB Atlas</Text>
        </Pressable>

        <Pressable
          style={styles.actionCard}
          onPress={onVerifyAccess}
          disabled={verifying}
        >
          <View style={[styles.actionIconWrap, { backgroundColor: Colors.blueLight }]}>
            <Text style={styles.actionIcon}>🛡️</Text>
          </View>
          <Text style={styles.actionTitle}>Verify Privileges</Text>
          <Text style={styles.actionDesc}>Backend token test</Text>
        </Pressable>
      </View>

      {verifiedStatus ? (
        <View style={styles.verifiedBox}>
          <Text style={styles.verifiedText}>{verifiedStatus}</Text>
        </View>
      ) : null}

      <View style={styles.lessonPreviewCard}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardHeaderTitle}>Recent Lessons</Text>
          <Pressable onPress={onNavigateToLessons}>
            <Text style={styles.linkText}>View All ({lessons.length}) →</Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator color={Colors.purple} style={{ marginVertical: 20 }} />
        ) : lessons.length === 0 ? (
          <Text style={styles.emptyText}>No lessons found in the database.</Text>
        ) : (
          lessons.slice(0, 3).map((lesson) => (
            <View key={lesson._id} style={styles.previewItem}>
              <View style={styles.previewInfo}>
                <Text style={styles.previewTitle}>{lesson.title}</Text>
                <Text style={styles.previewCategory}>
                  {lesson.category} • {lesson.language} • {lesson.difficulty}
                </Text>
              </View>
              <View
                style={[
                  styles.statusPill,
                  {
                    backgroundColor: lesson.isPublished
                      ? Colors.mint
                      : Colors.yellowLight,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusPillText,
                    {
                      color: lesson.isPublished ? Colors.green : Colors.yellow,
                    },
                  ]}
                >
                  {lesson.isPublished ? 'Published' : 'Draft'}
                </Text>
              </View>
            </View>
          ))
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  adminBanner: {
    backgroundColor: '#373256',
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
  },
  bannerBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 10,
  },
  bannerBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  bannerTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 6,
  },
  bannerSubtitle: {
    color: '#DDD7F0',
    fontSize: 13,
    lineHeight: 18,
  },
  sectionHeader: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.ink,
    marginTop: 18,
    marginBottom: 12,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 8,
  },
  statBox: {
    flex: 1,
    minWidth: '45%',
    borderRadius: 16,
    padding: 14,
  },
  statIcon: {
    fontSize: 24,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.ink,
  },
  statLabel: {
    fontSize: 12,
    color: Colors.muted,
    fontWeight: '600',
    marginTop: 2,
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  actionCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  actionIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  actionIcon: {
    fontSize: 18,
  },
  actionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.ink,
  },
  actionDesc: {
    fontSize: 11,
    color: Colors.muted,
    marginTop: 2,
  },
  verifiedBox: {
    backgroundColor: Colors.blueLight,
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.blue,
  },
  verifiedText: {
    fontSize: 13,
    color: Colors.blue,
    fontWeight: '600',
  },
  lessonPreviewCard: {
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 8,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.ink,
  },
  linkText: {
    color: Colors.purple,
    fontWeight: '700',
    fontSize: 13,
  },
  emptyText: {
    color: Colors.muted,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 16,
  },
  previewItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F5F2EF',
  },
  previewInfo: {
    flex: 1,
    marginRight: 8,
  },
  previewTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.ink,
  },
  previewCategory: {
    fontSize: 11,
    color: Colors.muted,
    marginTop: 2,
  },
  statusPill: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
