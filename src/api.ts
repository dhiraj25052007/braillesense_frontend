import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE_URL = 'http://10.15.128.29:5000';

const TOKEN_KEY = 'braillesense_token';

type ApiOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  authenticated?: boolean;
};

async function request<T>(
  path: string,
  options: ApiOptions = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (options.authenticated) {
    const token = await AsyncStorage.getItem(TOKEN_KEY);

    if (!token) {
      throw new Error('Please log in first.');
    }

    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body
      ? JSON.stringify(options.body)
      : undefined,
  });

  let data: any = {};
  try {
    data = await response.json();
  } catch {
    // Non-JSON response (e.g. gateway error or server down)
  }

  if (!response.ok) {
    throw new Error(data.message ?? `Request failed with status ${response.status}.`);
  }

  return data as T;
}

import type {
  ChildProfile,
  UserProfile,
  LessonItem,
  LessonCategory,
  LessonLanguage,
  LessonDifficulty,
  Lesson,
  CreateLessonInput,
  AdminTab,
  UserTab,
  TestQuestionOption,
  TestQuestion,
  TestItem,
  SubmitTestAnswer,
  TestSubmissionResult,
  TestAnswerReviewItem,
  SubmitTestResponse,
  TestAttemptHistoryItem,
  PersonalizedPracticeStatus,
  PersonalizedPracticeResponse,
} from './types';

export type {
  ChildProfile,
  UserProfile,
  LessonItem,
  LessonCategory,
  LessonLanguage,
  LessonDifficulty,
  Lesson,
  CreateLessonInput,
  AdminTab,
  UserTab,
  TestQuestionOption,
  TestQuestion,
  TestItem,
  SubmitTestAnswer,
  TestSubmissionResult,
  TestAnswerReviewItem,
  SubmitTestResponse,
  TestAttemptHistoryItem,
  PersonalizedPracticeStatus,
  PersonalizedPracticeResponse,
};

type LoginResponse = {
  message: string;
  token: string;
  user: UserProfile;
  child: ChildProfile | null;
};

export async function login(
  email: string,
  password: string,
): Promise<LoginResponse> {
  const result = await request<LoginResponse>(
    '/api/auth/login',
    {
      method: 'POST',
      body: { email, password },
    },
  );

  await AsyncStorage.setItem(TOKEN_KEY, result.token);
  return result;
}

export async function registerParent(data: {
  parentName: string;
  email: string;
  password: string;
  childName: string;
  childAge: number;
  preferredLanguage: 'English' | 'Hindi';
}) {
  return request<{ message: string; user: UserProfile }>(
    '/api/auth/register',
    {
      method: 'POST',
      body: data,
    },
  );
}

export async function getMyProfile() {
  return request<{
    message: string;
    user: UserProfile;
    child: ChildProfile | null;
  }>('/api/auth/me', { authenticated: true });
}

export async function getMyChild() {
  return request<{ message: string; child: ChildProfile }>(
    '/api/children/me',
    { authenticated: true },
  );
}

export async function updateMyChild(
  updates: Partial<Pick<ChildProfile, 'name' | 'age' | 'preferredLanguage'>>,
) {
  return request<{ message: string; child: ChildProfile }>(
    '/api/children/me',
    {
      method: 'PUT',
      body: updates,
      authenticated: true,
    },
  );
}

export async function getChildProgress() {
  return request<{
    childId: string;
    childName: string;
    completedItems: string[];
    completedAlphabets: string[];
    completedNumbers: string[];
  }>('/api/children/me/progress', {
    authenticated: true,
  });
}

export async function toggleChildProgress(itemIdentifier: string) {
  return request<{
    message: string;
    itemIdentifier: string;
    isCompleted: boolean;
    completedItems: string[];
    completedAlphabets: string[];
    completedNumbers: string[];
  }>('/api/children/me/progress/toggle', {
    method: 'POST',
    body: { itemIdentifier },
    authenticated: true,
  });
}

export async function getLessons() {
  return request<{ lessons: Lesson[] }>('/api/lessons', {
    authenticated: true,
  });
}

export async function getLesson(id: string) {
  return request<{ lesson: Lesson }>(`/api/lessons/${id}`, {
    authenticated: true,
  });
}

export async function getAdminLessons() {
  return request<{ lessons: Lesson[] }>('/api/lessons/admin', {
    authenticated: true,
  });
}

export async function createLesson(data: CreateLessonInput) {
  return request<{ message: string; lesson: Lesson }>('/api/lessons', {
    method: 'POST',
    body: data,
    authenticated: true,
  });
}

export async function updateLesson(
  id: string,
  updates: Partial<CreateLessonInput>,
) {
  return request<{ message: string; lesson: Lesson }>(`/api/lessons/${id}`, {
    method: 'PUT',
    body: updates,
    authenticated: true,
  });
}

export async function deleteLesson(id: string) {
  return request<{ message: string }>(`/api/lessons/${id}`, {
    method: 'DELETE',
    authenticated: true,
  });
}

// ==========================================
// Test / Quiz API functions
// ==========================================

export async function getPublishedTests() {
  return request<{ tests: TestItem[] }>('/api/tests/published', {
    authenticated: true,
  });
}

export async function getPublishedTestById(id: string) {
  return request<{ test: TestItem }>(`/api/tests/${id}`, {
    authenticated: true,
  });
}

export async function submitTest(id: string, answers: SubmitTestAnswer[]) {
  return request<SubmitTestResponse>(`/api/tests/${id}/submit`, {
    method: 'POST',
    body: { answers },
    authenticated: true,
  });
}

export async function getMyTestAttempts() {
  return request<{ attempts: TestAttemptHistoryItem[] }>(
    '/api/tests/my-attempts/history',
    { authenticated: true },
  );
}

export async function getPersonalizedPracticeStatus() {
  return request<PersonalizedPracticeStatus>(
    '/api/tests/personalized-practice/status',
    { authenticated: true },
  );
}

export async function generatePersonalizedPractice(
  category: 'Letters' | 'Numbers' | 'Combined' = 'Letters',
) {
  return request<PersonalizedPracticeResponse>(
    '/api/tests/personalized-practice',
    {
      method: 'POST',
      body: { category },
      authenticated: true,
    },
  );
}

// ==========================================
// Admin Test/Quiz API functions
// ==========================================

export async function getAdminTests() {
  return request<{ tests: TestItem[] }>('/api/tests/admin', {
    authenticated: true,
  });
}

export async function getAdminTestById(id: string) {
  return request<{ test: TestItem }>(`/api/tests/admin/${id}`, {
    authenticated: true,
  });
}

export async function createTest(data: {
  title: string;
  description?: string;
  language: 'English' | 'Hindi';
  category: 'Letters' | 'Numbers' | 'Combined';
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  questions: Array<{
    prompt?: string;
    questionType: 'letter' | 'number';
    braillePattern: number[][];
    options: Array<{ label: string }>;
    correctAnswer: string;
    marks?: number;
    explanation?: string;
  }>;
  isPublished?: boolean;
}) {
  return request<{ message: string; test: TestItem }>('/api/tests', {
    method: 'POST',
    body: data,
    authenticated: true,
  });
}

export async function updateTest(
  id: string,
  updates: Partial<Parameters<typeof createTest>[0]>,
) {
  return request<{ message: string; test: TestItem }>(`/api/tests/${id}`, {
    method: 'PATCH',
    body: updates,
    authenticated: true,
  });
}

export async function publishTest(id: string) {
  return request<{ message: string; test: TestItem }>(`/api/tests/${id}/publish`, {
    method: 'PATCH',
    authenticated: true,
  });
}

export async function verifyAdminAccess() {
  return request<{ message: string; role: string }>('/api/auth/admin-test', {
    authenticated: true,
  });
}

export async function logout() {
  await AsyncStorage.removeItem(TOKEN_KEY);
}
