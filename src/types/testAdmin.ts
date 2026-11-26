// Admin Test types
export type CreateTestQuestionOption = {
  label: string;
};

export type CreateTestQuestion = {
  prompt?: string;
  questionType: 'letter' | 'number';
  braillePattern: number[][];
  options: CreateTestQuestionOption[];
  correctAnswer: string;
  marks?: number;
  explanation?: string;
};

export type CreateTestInput = {
  title: string;
  description?: string;
  language: 'English' | 'Hindi';
  category: 'Letters' | 'Numbers';
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  questions: CreateTestQuestion[];
  isPublished?: boolean;
};
