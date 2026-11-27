/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(null),
  removeItem: jest.fn().mockResolvedValue(null),
}));

jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);

jest.mock('../src/api', () => ({
  getMyProfile: jest.fn().mockRejectedValue(new Error('No session')),
  getLessons: jest.fn().mockResolvedValue({ lessons: [] }),
  getAdminLessons: jest.fn().mockResolvedValue({ lessons: [] }),
  getPublishedTests: jest.fn().mockResolvedValue({ tests: [] }),
  getMyTestAttempts: jest.fn().mockResolvedValue({ attempts: [] }),
  getChildProgress: jest.fn().mockResolvedValue({
    childId: 'child-123',
    childName: 'Aarav',
    completedItems: [],
    completedAlphabets: [],
    completedNumbers: [],
    completedModules: [],
    unlockedModules: ['prologue'],
    modules: [{ id: 'prologue', completed: false, unlocked: true }],
  }),
  getLearningDashboard: jest.fn().mockResolvedValue({
    dashboard: {
      localDate: '2025-03-01',
      timezone: 'UTC',
      todayLearningSeconds: 0,
      todayLearningMinutes: 0,
      dailyGoalMinutes: 15,
      remainingSeconds: 900,
      remainingMinutes: 15,
      goalCompletionPercentage: 0,
      currentStreak: 0,
      longestStreak: 0,
      lastActivityDate: null,
      learningProgress: {
        completedItems: [],
        completedModules: [],
        unlockedModules: ['prologue'],
        modules: [{ id: 'prologue', completed: false, unlocked: true }],
      },
    },
  }),
  toggleChildProgress: jest.fn().mockResolvedValue({
    message: 'Progress updated',
    itemIdentifier: 'A',
    isCompleted: true,
    completedItems: ['A'],
    completedAlphabets: ['A'],
    completedNumbers: [],
  }),
  getPersonalizedPracticeStatus: jest.fn().mockResolvedValue({
    childName: 'Aarav',
    completedAlphabets: [],
    completedNumbers: [],
    lettersEligible: false,
    numbersEligible: false,
    combinedEligible: false,
  }),
  generatePersonalizedPractice: jest.fn().mockResolvedValue({
    eligible: false,
    category: 'Letters',
    message: 'Need more practice',
    test: null,
  }),
  logout: jest.fn().mockResolvedValue(undefined),
}));

import App from '../App';
import * as api from '../src/api';

jest.setTimeout(20000);
const activeRenderers = new Set<ReactTestRenderer.ReactTestRenderer>();

afterEach(async () => {
  await ReactTestRenderer.act(async () => {
    activeRenderers.forEach(renderer => renderer.unmount());
  });
  activeRenderers.clear();
});

test('renders AuthScreen when not authenticated', async () => {
  (api.getMyProfile as jest.Mock).mockRejectedValueOnce(new Error('No session'));

  let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
    activeRenderers.add(renderer);
  });

  const text = JSON.stringify(renderer?.toJSON());
  expect(text).toContain('Welcome back');
});

test('renders AdminScreen when authenticated user has admin role', async () => {
  (api.getMyProfile as jest.Mock).mockResolvedValueOnce({
    message: 'Success',
    user: {
      id: 'admin-id-123',
      name: 'BrailleSense Admin',
      email: 'admin@braillesense',
      role: 'admin',
    },
    child: null,
  });

  let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
    activeRenderers.add(renderer);
  });

  const text = JSON.stringify(renderer?.toJSON());
  expect(text).toContain('ADMINISTRATOR PORTAL');
  expect(text).toContain('Manage Lessons');
});

test('renders HomeScreen when authenticated user has user role', async () => {
  (api.getMyProfile as jest.Mock).mockResolvedValueOnce({
    message: 'Success',
    user: {
      id: 'user-id-456',
      name: 'Parent User',
      email: 'parent@example.com',
      role: 'user',
      preferredLanguage: 'English',
      learnerAge: 8,
      dailyGoalMinutes: 15,
      previousLearningExperience: 'beginner',
      onboardingCompleted: true,
    },
    child: {
      id: 'child-id-789',
      name: 'Sammy',
      age: 8,
      preferredLanguage: 'English',
    },
  });
  (api.getLessons as jest.Mock).mockResolvedValueOnce({
    lessons: [
      {
        _id: 'lesson-1',
        title: 'Meet the letter A',
        character: 'A',
        category: 'Letters',
        dots: [1],
        difficulty: 'beginner',
        order: 1,
      },
    ],
  });

  let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
    activeRenderers.add(renderer);
  });

  const text = JSON.stringify(renderer?.toJSON());
  expect(text).toContain('Hello, little star');
  expect(text).toContain('Meet the Letters');
});

test('shows onboarding before Home for an incomplete parent profile', async () => {
  (api.getMyProfile as jest.Mock).mockResolvedValueOnce({
    message: 'Success',
    user: {
      id: 'user-id-onboarding',
      name: 'Parent User',
      email: 'parent@example.com',
      role: 'user',
      preferredLanguage: 'Marathi',
      learnerAge: 8,
      dailyGoalMinutes: 15,
      previousLearningExperience: 'beginner',
      onboardingCompleted: false,
    },
    child: {
      id: 'child-id-onboarding',
      name: 'Sammy',
      age: 8,
      preferredLanguage: 'Marathi',
    },
  });

  let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
    activeRenderers.add(renderer);
  });

  const text = JSON.stringify(renderer?.toJSON());
  expect(text).toContain('Choose a language');
  expect(text).not.toContain('Hello, little star');
});

test('safely restricts access when user has an unknown role', async () => {
  (api.getMyProfile as jest.Mock).mockResolvedValueOnce({
    message: 'Success',
    user: {
      id: 'user-id-000',
      name: 'Suspicious User',
      email: 'suspicious@example.com',
      role: 'unknown_role',
    },
    child: null,
  });

  let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
    activeRenderers.add(renderer);
  });

  const text = JSON.stringify(renderer?.toJSON());
  expect(text).toContain('Unrecognized Account Role');
  expect(text).not.toContain('ADMINISTRATOR PORTAL');
});
