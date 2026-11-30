
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import {
  getChildProgress,
  getLearningDashboard,
  markChildProgressComplete,
  completeLearningModule,
  getLesson,
  getLessons,
  logout,
  toggleChildProgress,
  saveLearningModulePosition,
} from '../api';

import { Colors } from '../constants/theme';
import { navigationIcons } from '../assets/icons';
import { SharedHeader } from '../components/SharedHeader';
import { BleProvider } from '../context/BleContext';
import { bleService } from '../services/bleService';
import { OnboardingScreen } from './OnboardingScreen';
import { useLearningSessionTracker } from '../hooks/useLearningSessionTracker';

import type {
  ChildProgress,
  ChildProfile,
  LearningDashboard,
  LearningModuleId,
  LearningCheckpoint,
  Lesson,
  UserProfile,
  UserTab,
} from '../types';

import { LearnScreen } from './user/LearnScreen';
import { PracticeScreen } from './user/PracticeScreen';
import { ProfileScreen } from './user/ProfileScreen';
import { UserDashboardScreen } from './user/UserDashboardScreen';

export type HomeScreenProps = {
  user?: UserProfile | null;
  child?: ChildProfile | null;
  onUserUpdated?: (user: UserProfile) => void;
  onLogout?: () => void;
};

export default function HomeScreen({
  user,
  child,
  onUserUpdated,
  onLogout,
}: HomeScreenProps = {}) {
  const insets = useSafeAreaInsets();

  const [tab, setTab] = useState<UserTab>('Home');
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(true);
  const [lessonError, setLessonError] = useState('');
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(
    null,
  );
  const [dashboard, setDashboard] = useState<LearningDashboard | null>(null);
  const [dashboardError, setDashboardError] = useState('');
  const [progressError, setProgressError] = useState('');
  const [childProgress, setChildProgress] = useState<ChildProgress | null>(null);
  const [activeLearningModule, setActiveLearningModule] =
    useState<LearningModuleId | 'practice' | null>(null);
  const [editingPreferences, setEditingPreferences] = useState(false);

  const refreshDashboard = useCallback(async () => {
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const response = await getLearningDashboard(timezone);
      setDashboard(response.dashboard);
      setDashboardError('');
    } catch (error) {
      setDashboardError(
        error instanceof Error ? error.message : 'Could not load dashboard statistics.',
      );
    }
  }, []);

  const registerLearningActivity = useLearningSessionTracker(
    activeLearningModule,
    refreshDashboard,
    child?.id ?? null,
  );

  // Track completed items by unique ID: `${lessonId}_${character}`
  const [completedItems, setCompletedItems] = useState<string[]>(
    child?.completedItems || [],
  );
  const completedItemsRef = useRef<string[]>(completedItems);
  useEffect(() => {
    completedItemsRef.current = completedItems;
  }, [completedItems]);

  useEffect(() => {
    if (tab === 'Home') {
      refreshDashboard().catch((error) =>
        console.error('Could not refresh dashboard data:', error),
      );
    }
  }, [tab, refreshDashboard]);

  // Fetch published lessons from the backend.
  const fetchPublishedLessons = useCallback(async () => {
    setLoadingLessons(true);
    setLessonError('');

    try {
      const response = await getLessons();
      const loaded = response.lessons ?? [];

      setLessons(loaded);

      // Automatically select the first published lesson.
      if (loaded.length > 0) {
        setSelectedLessonId((prev) => prev ?? loaded[0]._id);
      }
    } catch (err) {
      setLessonError(
        err instanceof Error
          ? err.message
          : 'Could not connect to the backend server to load lessons.',
      );
    } finally {
      setLoadingLessons(false);
    }
  }, []);

  // Initial lesson and child progress loading.
  useEffect(() => {
    let active = true;

    getLessons()
      .then((response) => {
        if (!active) return;

        const loaded = response.lessons ?? [];

        setLessons(loaded);

        if (loaded.length > 0) {
          setSelectedLessonId((prev) => prev ?? loaded[0]._id);
        }
      })
      .catch((err) => {
        if (!active) return;

        setLessonError(
          err instanceof Error
            ? err.message
            : 'Could not connect to the backend server to load lessons.',
        );
      })
      .finally(() => {
        if (active) {
          setLoadingLessons(false);
        }
      });

    // Fetch persisted child learning progress.
    getChildProgress()
      .then((res) => {
        if (!active) return;

        setChildProgress(res);
        if (res && Array.isArray(res.completedItems)) {
          setCompletedItems(res.completedItems);
        }
      })
      .catch((error) => {
        if (active) {
          setProgressError(
            error instanceof Error
              ? `Could not load saved learning progress: ${error.message}`
              : 'Could not load saved learning progress.',
          );
        }
      });

    return () => {
      active = false;
    };
  }, []);

  // Verify a lesson using GET /api/lessons/:id.
  const handleVerifyLesson = useCallback(
    async (id: string): Promise<Lesson | null> => {
      const response = await getLesson(id);
      return response.lesson ?? null;
    },
    [],
  );

  // Toggle completion and synchronize with the backend.
  const toggleItemComplete = async (identifier: string) => {
    setProgressError('');
    // Optimistic local update.
    setCompletedItems((prev) =>
      prev.includes(identifier)
        ? prev.filter((id) => id !== identifier)
        : [...prev, identifier],
    );

    try {
      const response = await toggleChildProgress(identifier);

      if (response && Array.isArray(response.completedItems)) {
        setCompletedItems(response.completedItems);
        setProgressError('');
      }
    } catch (err) {
      setProgressError(
        err instanceof Error
          ? `Could not save learning progress: ${err.message}`
          : 'Could not save learning progress.',
      );
      console.warn(
        'Could not sync progress toggle with backend:',
        err,
      );
    }
  };

  // Idempotent completion helper used when pressing Next so already-learnt items are never un-marked.
  const markItemComplete = useCallback(async (identifier: string) => {
    if (!identifier || completedItemsRef.current.includes(identifier)) {
      return;
    }

    const updated = [...completedItemsRef.current, identifier];
    const previous = completedItemsRef.current;
    completedItemsRef.current = updated;
    setCompletedItems(updated);
    setProgressError('');

    try {
      const response = await markChildProgressComplete(identifier);

      if (response && Array.isArray(response.completedItems)) {
        completedItemsRef.current = response.completedItems;
        setCompletedItems(response.completedItems);
        setChildProgress((currentProgress) =>
          currentProgress ? { ...currentProgress, ...response } : currentProgress,
        );
      }
      setProgressError('');
    } catch (err) {
      completedItemsRef.current = previous;
      setCompletedItems(previous);
      setProgressError(
        err instanceof Error
          ? `Could not save learning progress: ${err.message}`
          : 'Could not save learning progress.',
      );
      console.warn(
        'Could not sync progress completion with backend:',
        err,
      );
      throw err;
    }
  }, []);

  const handleCompleteModule = useCallback(
    async (moduleId: LearningModuleId) => {
      try {
        const response = await completeLearningModule(moduleId);
        setChildProgress((previous) =>
          previous
            ? {
                ...previous,
                ...response.progress,
              }
            : previous,
        );
        setProgressError('');
        await refreshDashboard();
      } catch (error) {
        setProgressError(
          error instanceof Error
            ? `Could not save module completion: ${error.message}`
            : 'Could not save module completion.',
        );
        throw error;
      }
    },
    [refreshDashboard],
  );

  const handleSaveModulePosition = useCallback(
    async (
      moduleId: LearningModuleId,
      currentIndex: number,
      currentItemId: string | null,
      completed: boolean,
      checkpoint?: LearningCheckpoint | null,
    ) => {
      try {
        const response = await saveLearningModulePosition(
          moduleId,
          currentIndex,
          currentItemId,
          completed,
          new Date().toISOString(),
          checkpoint,
        );
        setChildProgress((previous) =>
          previous
            ? {
                ...previous,
                ...response.progress,
              }
            : previous,
        );
        setProgressError('');
      } catch (error) {
        setProgressError(
          error instanceof Error
            ? `Could not save resume position: ${error.message}`
            : 'Could not save resume position.',
        );
        throw error;
      }
    },
    [],
  );

  const handlePracticeActivityChange = useCallback((active: boolean) => {
    setActiveLearningModule(active ? 'practice' : null);
  }, []);
  const handlePracticeInteraction = useCallback(
    () => registerLearningActivity('practice'),
    [registerLearningActivity],
  );

  // Disconnect BLE and log out.
  const handleLogout = async () => {
    try {
      await bleService.disconnect();
    } catch {
      // Ignore BLE disconnect errors during logout.
    }

    try {
      await logout();
    } catch {
      // Ignore logout errors.
    }

    onLogout?.();
  };

  return (
    <BleProvider>
      <SafeAreaView
        style={styles.safe}
        edges={['top', 'left', 'right']}
      >
        <StatusBar barStyle="dark-content" />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onTouchStart={() => registerLearningActivity()}
        >
          <View style={styles.contentConstrained}>
            <SharedHeader currentStreak={dashboard?.currentStreak ?? null} />
            {!!progressError && (
              <View style={styles.progressError}>
                <Text style={styles.progressErrorText}>{progressError}</Text>
                <Pressable
                  onPress={() => setProgressError('')}
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss progress warning"
                >
                  <Text style={styles.progressErrorDismiss}>Dismiss</Text>
                </Pressable>
              </View>
            )}

            {tab === 'Home' && (
              <UserDashboardScreen
                lessons={lessons}
                completedCount={completedItems.length}
                dashboard={dashboard}
                dashboardError={dashboardError}
                onNavigateTab={setTab}
                onSelectLessonId={setSelectedLessonId}
              />
            )}

            {tab === 'Learn' && (
              <LearnScreen
                lessons={lessons}
                preferredLanguage={
                  child?.preferredLanguage ?? user?.preferredLanguage ?? 'English'
                }
                loading={loadingLessons}
                errorMessage={lessonError}
                onRetry={fetchPublishedLessons}
                completedItems={completedItems}
                onToggleComplete={toggleItemComplete}
                onMarkComplete={markItemComplete}
                selectedLessonId={selectedLessonId}
                onSelectLessonId={setSelectedLessonId}
                onVerifyLesson={handleVerifyLesson}
                moduleStatuses={
                  childProgress?.modules ??
                  dashboard?.learningProgress.modules ??
                  []
                }
                onCompleteModule={handleCompleteModule}
                onLearningActivityChange={setActiveLearningModule}
                onLearningInteraction={registerLearningActivity}
                modulePositions={
                  childProgress?.moduleProgress ??
                  dashboard?.learningProgress.moduleProgress ??
                  []
                }
                onSaveModulePosition={handleSaveModulePosition}
              />
            )}

            {tab === 'Practice' && (
              <PracticeScreen
                lessons={lessons}
                completedItems={completedItems}
                onNavigateTab={setTab}
                onLearningActivityChange={handlePracticeActivityChange}
                onLearningInteraction={handlePracticeInteraction}
              />
            )}

            {tab === 'Profile' && (
              <ProfileScreen
                user={user}
                child={child}
                completedCount={completedItems.length}
                currentStreak={dashboard?.currentStreak ?? null}
                longestStreak={dashboard?.longestStreak ?? null}
                onEditPreferences={() => {
                  setActiveLearningModule(null);
                  setEditingPreferences(true);
                }}
                onLogout={handleLogout}
              />
            )}

            <Text style={styles.footer}>
              Made for every little learner
            </Text>
          </View>
        </ScrollView>

        {/* Bottom Navigation */}
        <View
          style={[
            styles.bottomNav,
            {
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          {(
            [
              { name: 'Home', label: 'Home', source: navigationIcons.home },
              { name: 'Learn', label: 'Learn', source: navigationIcons.learn },
              { name: 'Practice', label: 'Practice', source: navigationIcons.practice },
              { name: 'Profile', label: 'Profile', source: navigationIcons.profile },
            ] as const
          ).map((item) => {
            const active = tab === item.name;
            const iconColor = active ? Colors.purple : Colors.muted;

            return (
              <Pressable
                key={item.name}
                onPress={() => setTab(item.name)}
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
                  <Image
                    source={item.source}
                    style={styles.navIcon}
                    resizeMode="contain"
                    tintColor={iconColor}
                  />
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
      </SafeAreaView>
      <Modal
        visible={editingPreferences && !!user}
        animationType="slide"
        onRequestClose={() => setEditingPreferences(false)}
      >
        {user && (
          <OnboardingScreen
            user={user}
            childName={child?.name}
            editing
            onCancel={() => setEditingPreferences(false)}
            onComplete={(updatedUser) => {
              onUserUpdated?.(updatedUser);
              setEditingPreferences(false);
            }}
          />
        )}
      </Modal>
    </BleProvider>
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
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
  },
  contentConstrained: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
  },
  progressError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.dangerLight,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  progressErrorText: {
    flex: 1,
    color: Colors.danger,
    fontSize: 12,
    lineHeight: 17,
  },
  progressErrorDismiss: {
    color: Colors.danger,
    fontSize: 11,
    fontWeight: '800',
  },
  footer: {
    textAlign: 'center',
    fontSize: 12,
    color: Colors.muted,
    marginTop: 20,
    marginBottom: 10,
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
  navIcon: {
    width: 22,
    height: 22,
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
