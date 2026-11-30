export type ChildProfile = {
  id: string;
  name: string;
  age: number;
  preferredLanguage: 'English' | 'Hindi' | 'Marathi';
  completedItems?: string[];
};

export type PreferredLanguage = 'English' | 'Hindi' | 'Marathi';
export type DailyGoalMinutes = 5 | 10 | 15 | 20 | 30;
export type LearningExperience =
  | 'beginner'
  | 'some familiarity'
  | 'knows basics'
  | 'learned previously';

export type UserProfile = {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  preferredLanguage: PreferredLanguage;
  learnerAge: number | null;
  dailyGoalMinutes: DailyGoalMinutes;
  previousLearningExperience: LearningExperience;
  onboardingCompleted: boolean;
};

export type OnboardingPreferences = Pick<
  UserProfile,
  | 'preferredLanguage'
  | 'learnerAge'
  | 'dailyGoalMinutes'
  | 'previousLearningExperience'
>;

export type LearningModuleId =
  | 'prologue'
  | 'alphabets'
  | 'numbers'
  | 'small_words'
  | 'math_symbols'
  | 'punctuation'
  | 'grade2_words';

export type LearningModuleStatus = {
  id: LearningModuleId;
  completed: boolean;
  unlocked: boolean;
};

export type LearningModulePosition = {
  moduleId: LearningModuleId;
  currentIndex: number;
  currentItemId: string | null;
  completed: boolean;
  lastUpdatedAt: string | null;
  checkpoint?: LearningCheckpoint | null;
};

export type LearningCheckpointAnswer = {
  questionId: string;
  itemId: string;
  status: 'pending' | 'correct' | 'wrong' | 'skipped';
};

export type LearningCheckpoint = {
  batchId: string | null;
  itemIds: string[];
  questionOrder: string[];
  currentQuestionIndex: number;
  answers: LearningCheckpointAnswer[];
  completed: boolean;
  introductionShown: boolean;
  lastUpdatedAt: string | null;
};

export type ChildProgress = {
  childId: string;
  childName: string;
  completedItems: string[];
  completedAlphabets: string[];
  completedNumbers: string[];
  completedModules: LearningModuleId[];
  unlockedModules: LearningModuleId[];
  modules: LearningModuleStatus[];
  moduleProgress: LearningModulePosition[];
};

export type LearningDashboard = {
  localDate: string;
  timezone: string;
  todayLearningSeconds: number;
  todayLearningMinutes: number;
  dailyGoalMinutes: DailyGoalMinutes;
  remainingSeconds: number;
  remainingMinutes: number;
  goalCompletionPercentage: number;
  currentStreak: number;
  longestStreak: number;
  lastActivityDate: string | null;
  learningProgress: Omit<ChildProgress, 'childId' | 'childName' | 'completedAlphabets' | 'completedNumbers'>;
};

export type LearningSessionInput = {
  idempotencyKey: string;
  startedAt: string;
  endedAt: string;
  activeDurationSeconds: number;
  timezone: string;
  moduleId: LearningModuleId | 'practice';
};

export type LessonItem = {
  _id?: string;
  character: string;
  braillePattern: number[];
  explanation?: string;
  translations?: LessonItemTranslations;
};

export type LessonCategory = 'Letters' | 'Numbers' | 'Words' | 'Basics';
export type LessonLanguage = PreferredLanguage;
export type LessonDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export type LessonTranslation = {
  title?: string;
  description?: string;
};

export type LessonLocaleKey = 'hi' | 'mr';

export type LessonTranslations = Partial<
  Record<LessonLocaleKey, LessonTranslation>
>;

export type LessonItemTranslations = Partial<
  Record<
    LessonLocaleKey,
    { explanation?: string }
  >
>;

export type Lesson = {
  _id: string;
  title: string;
  description: string;
  language: LessonLanguage;
  translations?: LessonTranslations;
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
  translations?: LessonTranslations;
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
