import React, { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  createLesson,
  deleteLesson,
  getAdminLessons,
  logout,
  updateLesson,
  verifyAdminAccess,
} from '../api';
import { Colors } from '../constants/theme';
import type {
  AdminTab,
  CreateLessonInput,
  Lesson,
  UserProfile,
} from '../types';
import { AdminDashboardScreen } from './admin/AdminDashboardScreen';
import { AdminLessonsScreen } from './admin/AdminLessonsScreen';
import { AdminPlatformScreen } from './admin/AdminPlatformScreen';
import { AdminProfileScreen } from './admin/AdminProfileScreen';
import { AdminTestsScreen } from './admin/AdminTestsScreen';
import { LessonDetailModal } from './admin/LessonDetailModal';
import { LessonFormModal } from './admin/LessonFormModal';

export type AdminScreenProps = {
  user: UserProfile;
  onLogout: () => void;
};

export default function AdminScreen({ user, onLogout }: AdminScreenProps) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<AdminTab>('Dashboard');
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Verification state
  const [verifying, setVerifying] = useState(false);
  const [verifiedStatus, setVerifiedStatus] = useState<string | null>(null);

  // Lesson Form Modal (Handles both Create and Edit)
  const [formVisible, setFormVisible] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [formInitialLesson, setFormInitialLesson] = useState<Lesson | null>(null);
  const [savingLesson, setSavingLesson] = useState(false);

  // Detail Modal
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);

  const fetchLessons = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const result = await getAdminLessons();
      setLessons(result.lessons ?? []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not fetch admin lessons.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLessons();
  }, []);

  const handleTogglePublish = async (lesson: Lesson) => {
    try {
      const nextState = !lesson.isPublished;
      await updateLesson(lesson._id, { isPublished: nextState });
      setLessons((prev) =>
        prev.map((l) =>
          l._id === lesson._id ? { ...l, isPublished: nextState } : l,
        ),
      );
      if (selectedLesson?._id === lesson._id) {
        setSelectedLesson((prev) =>
          prev ? { ...prev, isPublished: nextState } : null,
        );
      }
      setSuccessMsg(
        `Lesson "${lesson.title}" is now ${
          nextState ? 'Published' : 'Draft'
        }.`,
      );
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to update lesson.',
      );
    }
  };

  const handleDeleteLesson = async (lessonId: string, title: string) => {
    try {
      await deleteLesson(lessonId);
      setLessons((prev) => prev.filter((l) => l._id !== lessonId));
      if (selectedLesson?._id === lessonId) {
        setSelectedLesson(null);
      }
      setSuccessMsg(`Lesson "${title}" was deleted.`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to delete lesson.',
      );
    }
  };

  // Open Create Mode
  const handleOpenCreate = () => {
    setErrorMsg('');
    setFormMode('create');
    setFormInitialLesson(null);
    setFormVisible(true);
  };

  // Open Edit Mode
  const handleOpenEdit = (lesson: Lesson) => {
    setErrorMsg('');
    setFormMode('edit');
    setFormInitialLesson(lesson);
    setFormVisible(true);
  };

  // Save Lesson (handles create or update)
  const handleSaveLesson = async (
    payload: CreateLessonInput,
    lessonId?: string,
  ) => {
    setSavingLesson(true);
    setErrorMsg('');
    try {
      if (formMode === 'edit' && lessonId) {
        // Update existing lesson (TASK 1)
        const result = await updateLesson(lessonId, payload);
        setLessons((prev) =>
          prev.map((l) => (l._id === lessonId ? result.lesson : l)),
        );
        if (selectedLesson?._id === lessonId) {
          setSelectedLesson(result.lesson);
        }
        setSuccessMsg(`Lesson "${result.lesson.title}" updated successfully!`);
      } else {
        // Create new lesson
        const result = await createLesson(payload);
        setLessons((prev) => [result.lesson, ...prev]);
        setSuccessMsg(`Lesson "${result.lesson.title}" created successfully!`);
      }

      setFormVisible(false);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : `Failed to ${formMode === 'edit' ? 'update' : 'create'} lesson.`,
      );
    } finally {
      setSavingLesson(false);
    }
  };

  const handleVerifyAccess = async () => {
    setVerifying(true);
    setVerifiedStatus(null);
    try {
      const res = await verifyAdminAccess();
      setVerifiedStatus(`Verified: ${res.message} (Role: ${res.role})`);
    } catch (err) {
      setVerifiedStatus(
        `Verification Failed: ${
          err instanceof Error ? err.message : 'Access denied.'
        }`,
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    onLogout();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" />

      {/* Top Header */}
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <View style={styles.brandIcon}>
            <Text style={styles.brandIconText}>⠿</Text>
          </View>
          <View>
            <View style={styles.brandTitleRow}>
              <Text style={styles.brandName}>BrailleSense</Text>
              <View style={styles.adminPill}>
                <Text style={styles.adminPillText}>ADMIN</Text>
              </View>
            </View>
            <Text style={styles.adminSubtitle}>{user.name}</Text>
          </View>
        </View>

        <Pressable
          style={styles.topLogoutButton}
          onPress={handleLogout}
          accessibilityRole="button"
          accessibilityLabel="Log out of admin"
        >
          <Text style={styles.topLogoutText}>Log out</Text>
        </Pressable>
      </View>

      {/* Alerts */}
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

      {/* Main Content */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.contentConstrained}>
          {tab === 'Dashboard' && (
            <AdminDashboardScreen
              user={user}
              lessons={lessons}
              loading={loading}
              verifying={verifying}
              verifiedStatus={verifiedStatus}
              onNavigateToLessons={() => setTab('Lessons')}
              onOpenCreateLesson={handleOpenCreate}
              onRefresh={fetchLessons}
              onVerifyAccess={handleVerifyAccess}
            />
          )}
          {tab === 'Lessons' && (
            <AdminLessonsScreen
              lessons={lessons}
              loading={loading}
              onOpenCreate={handleOpenCreate}
              onOpenEdit={handleOpenEdit}
              onSelectLesson={setSelectedLesson}
              onTogglePublish={handleTogglePublish}
              onDeleteLesson={handleDeleteLesson}
            />
          )}
          {tab === 'Tests' && <AdminTestsScreen />}
          {tab === 'Platform' && <AdminPlatformScreen />}
          {tab === 'Profile' && (
            <AdminProfileScreen
              user={user}
              verifying={verifying}
              verifiedStatus={verifiedStatus}
              onVerifyAccess={handleVerifyAccess}
              onLogout={handleLogout}
            />
          )}
        </View>
      </ScrollView>

      {/* Bottom Navigation */}
      <View
        style={[
          styles.bottomNav,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        {(
          [
            { key: 'Dashboard', icon: '', label: 'Dashboard' },
            { key: 'Lessons', icon: '', label: 'Lessons' },
            { key: 'Tests', icon: '', label: 'Tests' },
            { key: 'Platform', icon: '', label: 'Platform' },
            { key: 'Profile', icon: '', label: 'Profile' },
          ] as const
        ).map((item) => {
          const active = tab === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => {
                setErrorMsg('');
                setTab(item.key);
              }}
              style={styles.navItem}
              accessibilityRole="button"
              accessibilityLabel={`${item.label} tab`}
            >
              <View
                style={[
                  styles.navIconWrap,
                  active && styles.navIconWrapActive,
                ]}
              >
                <Text style={styles.navEmoji}>{item.icon}</Text>
              </View>
              <Text
                style={[
                  styles.navLabel,
                  active && styles.navLabelActive,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Create / Edit Lesson Modal */}
      <LessonFormModal
        visible={formVisible}
        mode={formMode}
        initialLesson={formInitialLesson}
        onClose={() => setFormVisible(false)}
        onSubmit={handleSaveLesson}
        saving={savingLesson}
        errorMessage={errorMsg}
      />

      {/* Lesson Details Modal */}
      <LessonDetailModal
        lesson={selectedLesson}
        onClose={() => setSelectedLesson(null)}
        onEdit={(lesson) => {
          setSelectedLesson(null);
          handleOpenEdit(lesson);
        }}
        onTogglePublish={handleTogglePublish}
        onDelete={handleDeleteLesson}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 32,
  },
  contentConstrained: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.purpleLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandIconText: {
    fontSize: 24,
    color: Colors.purple,
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandName: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.ink,
  },
  adminPill: {
    backgroundColor: Colors.purple,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  adminPillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  adminSubtitle: {
    fontSize: 12,
    color: Colors.muted,
  },
  topLogoutButton: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: Colors.dangerLight,
  },
  topLogoutText: {
    color: Colors.danger,
    fontWeight: '700',
    fontSize: 12,
  },
  alertError: {
    backgroundColor: Colors.dangerLight,
    marginHorizontal: 18,
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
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
    marginHorizontal: 18,
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
    borderLeftWidth: 4,
    borderLeftColor: Colors.green,
  },
  alertSuccessText: {
    color: Colors.green,
    fontSize: 13,
    fontWeight: '700',
  },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderRadius: 24,
    marginHorizontal: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingTop: 8,
    paddingHorizontal: 8,
    justifyContent: 'space-around',
    elevation: 8,
    shadowColor: '#30334A',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -2 },
  },
  navItem: {
    alignItems: 'center',
    flex: 1,
    minHeight: 56,
    justifyContent: 'center',
  },
  navIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  navIconWrapActive: {
    backgroundColor: Colors.purpleLight,
  },
  navEmoji: {
    fontSize: 18,
  },
  navLabel: {
    fontSize: 11,
    color: Colors.muted,
    fontWeight: '600',
  },
  navLabelActive: {
    color: Colors.purple,
    fontWeight: '800',
  },
});
