export type ChildProfile = {
  id: string;
  name: string;
  age: number;
  preferredLanguage: 'English' | 'Hindi';
  completedItems?: string[];
};

export type UserProfile = {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
};

export type LessonItem = {
  _id?: string;
  character: string;
  braillePattern: number[];
  explanation?: string;
};

export type LessonCategory = 'Letters' | 'Numbers' | 'Words' | 'Basics';
export type LessonLanguage = 'English' | 'Hindi';
export type LessonDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export type Lesson = {
  _id: string;
  title: string;
  description: string;
  language: LessonLanguage;
  category: LessonCategory;
  difficulty: LessonDifficulty;
  content: LessonItem[];
  isPublished: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type CreateLessonInput = {
  title: string;
  description: string;
  language: LessonLanguage;
  category: LessonCategory;
  difficulty: LessonDifficulty;
  content: LessonItem[];
  isPublished: boolean;
};

export type AdminTab = 'Dashboard' | 'Lessons' | 'Tests' | 'Platform' | 'Profile';
export type UserTab = 'Home' | 'Learn' | 'Practice' | 'Profile';

// ==========================================
// Test / Quiz Types (Backend matching)
// ==========================================

export type TestQuestionOption = {
  _id: string;
  label: string;
};

export type TestQuestion = {
  _id: string;
  prompt: string;
  questionType: 'letter' | 'number';
  braillePattern: number[][];
  options: TestQuestionOption[];
  marks: number;
  explanation?: string;
};

export type TestItem = {
  _id: string;
  title: string;
  description: string;
  language: 'English' | 'Hindi';
  category: 'Letters' | 'Numbers' | 'Combined';
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  brailleGrade: number;
  questions?: TestQuestion[];
  isPublished: boolean;
  isPersonalized?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type PersonalizedPracticeStatus = {
  childName: string;
  completedAlphabets: string[];
  completedNumbers: string[];
  lettersEligible: boolean;
  numbersEligible: boolean;
  combinedEligible: boolean;
};

export type PersonalizedPracticeResponse = {
  eligible: boolean;
  category: 'Letters' | 'Numbers' | 'Combined';
  eligibleCount?: number;
  eligibleItems?: string[];
  completedCount?: number;
  completedItems?: string[];
  minimumRequired?: number;
  message?: string;
  test?: TestItem | null;
};

export type SubmitTestAnswer = {
  questionId: string;
  selectedOption: string | null;
};

export type TestSubmissionResult = {
  attemptId: string;
  totalQuestions: number;
  correctAnswers: number;
  totalMarks: number;
  score: number;
  percentage: number;
};

export type TestAnswerReviewItem = {
  questionId: string;
  selectedOption: string | null;
  correctOption: string;
  correctAnswer: string;
  isCorrect: boolean;
  marksAwarded: number;
  explanation?: string;
};

export type SubmitTestResponse = {
  message: string;
  result: TestSubmissionResult;
  review: TestAnswerReviewItem[];
};

export type TestAttemptHistoryItem = {
  _id: string;
  test: {
    _id: string;
    title: string;
    category: string;
    difficulty: string;
    language: string;
  } | null;
  answers: {
    questionId: string;
    selectedOption: string | null;
    isCorrect: boolean;
    marksAwarded: number;
  }[];
  totalQuestions: number;
  correctAnswers: number;
  totalMarks: number;
  score: number;
  percentage: number;
  completedAt: string;
  createdAt?: string;
};
