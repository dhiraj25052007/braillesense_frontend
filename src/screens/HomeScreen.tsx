import React, { useCallback, useEffect, useState } from 'react';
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
  getChildProgress,
  getLesson,
  getLessons,
  logout,
  toggleChildProgress,
} from '../api';
import { Colors } from '../constants/theme';
import type { ChildProfile, Lesson, UserProfile, UserTab } from '../types';
import { LearnScreen } from './user/LearnScreen';
import { PracticeScreen } from './user/PracticeScreen';
import { ProfileScreen } from './user/ProfileScreen';
import { UserDashboardScreen } from './user/UserDashboardScreen';

export type HomeScreenProps = {
  user?: UserProfile | null;
  child?: ChildProfile | null;
  onLogout?: () => void;
};

export default function HomeScreen({
  user,
  child,
  onLogout,
}: HomeScreenProps = {}) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<UserTab>('Home');
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(true);
  const [lessonError, setLessonError] = useState('');
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);

  // Track completed items by unique ID: `${lessonId}_${character}`
  const [completedItems, setCompletedItems] = useState<string[]>(
    child?.completedItems || [],
  );

  // Dynamic backend lesson loading (TASK 3 requirement)
  const fetchPublishedLessons = useCallback(async () => {
    setLoadingLessons(true);
    setLessonError('');
    try {
      const response = await getLessons();
      const loaded = response.lessons ?? [];
      setLessons(loaded);

      // Auto-select the first published lesson if not selected
      if (loaded.length > 0 && !selectedLessonId) {
        setSelectedLessonId(loaded[0]._id);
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
  }, [selectedLessonId]);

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
        if (active) setLoadingLessons(false);
      });

    // Fetch child's persisted learning progress from backend
    getChildProgress()
      .then((res) => {
        if (!active) return;
        if (res && Array.isArray(res.completedItems)) {
          setCompletedItems(res.completedItems);
        }
      })
      .catch(() => {
        // Silently use existing profile completedItems if offline
      });

    return () => {
      active = false;
    };
  }, []);

  // Verification helper using backend GET /api/lessons/:id (TASK 3 requirement)
  const handleVerifyLesson = useCallback(async (id: string): Promise<Lesson | null> => {
    try {
      const res = await getLesson(id);
      return res.lesson ?? null;
    } catch {
      return null;
    }
  }, []);

  const toggleItemComplete = async (identifier: string) => {
    // Optimistic local update
    setCompletedItems((prev) =>
      prev.includes(identifier)
        ? prev.filter((id) => id !== identifier)
        : [...prev, identifier],
    );

    // Persist to MongoDB backend
    try {
      const res = await toggleChildProgress(identifier);
      if (res && Array.isArray(res.completedItems)) {
        setCompletedItems(res.completedItems);
      }
    } catch (err) {
      console.warn('Could not sync progress toggle with backend:', err);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      // Ignore logout errors
    }
    onLogout?.();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.contentConstrained}>
          {tab === 'Home' && (
            <UserDashboardScreen
              lessons={lessons}
              completedCount={completedItems.length}
              onNavigateTab={setTab}
              onSelectLessonId={setSelectedLessonId}
            />
          )}

          {tab === 'Learn' && (
            <LearnScreen
              lessons={lessons}
              loading={loadingLessons}
              errorMessage={lessonError}
              onRetry={fetchPublishedLessons}
              completedItems={completedItems}
              onToggleComplete={toggleItemComplete}
              selectedLessonId={selectedLessonId}
              onSelectLessonId={setSelectedLessonId}
              onVerifyLesson={handleVerifyLesson}
            />
          )}

          {tab === 'Practice' && (
            <PracticeScreen
              lessons={lessons}
              completedItems={completedItems}
              onNavigateTab={setTab}
            />
          )}

          {tab === 'Profile' && (
            <ProfileScreen
              user={user}
              child={child}
              completedCount={completedItems.length}
              onLogout={handleLogout}
            />
          )}

          <Text style={styles.footer}>
            Made with 💛 for every little learner
          </Text>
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
            { name: 'Home', emoji: '🏡', label: 'Home' },
            { name: 'Learn', emoji: '📚', label: 'Learn' },
            { name: 'Practice', emoji: '🎯', label: 'Practice' },
            { name: 'Profile', emoji: '🧸', label: 'Profile' },
          ] as const
        ).map((item) => {
          const active = tab === item.name;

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
                <Text style={styles.navEmoji}>{item.emoji}</Text>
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
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: 8,
    paddingHorizontal: 12,
    justifyContent: 'space-around',
  },
  navItem: {
    alignItems: 'center',
    flex: 1,
  },
  navIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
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
