/**
 * Shared Quiz Session Utilities
 *
 * Extracts reusable question-generation, option-matching feedback, and
 * answer-validation logic shared between PracticeScreen (Test tab) and the
 * integrated 5-alphabet checkpoint test inside LearnScreen.
 */

import type { LearnModuleItem } from '../constants/learnModules';
import type { VoiceLanguage } from './voiceService';
import type { TestQuestion, TestQuestionOption } from '../types';

export type CheckpointQuestion = TestQuestion & {
  targetCharacter: string;
  correctOptionId: string;
};

export type CheckpointQuiz = {
  id: string;
  title: string;
  batchLabel: string;
  questions: CheckpointQuestion[];
};

export function buildCheckpointQuiz(
  batchItems: LearnModuleItem[],
  moduleId: 'alphabets' | 'numbers',
  options: { shuffleQuestions?: boolean } = {},
): CheckpointQuiz {
  const orderedBatch = options.shuffleQuestions
    ? shuffleArray(batchItems)
    : [...batchItems];
  const first = batchItems[0]?.character ?? '';
  const last = batchItems[batchItems.length - 1]?.character ?? first;
  const batchLabel = first === last ? first : `${first}–${last}`;
  const isNumbers = moduleId === 'numbers';

  const questions: CheckpointQuestion[] = orderedBatch.map((item, idx) => {
    const target = item.character.trim();
    const pool = isNumbers
      ? ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']
      : ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'];
    const distractors = shuffleArray(pool.filter((value) => value !== target)).slice(0, 3);
    const labels = shuffleArray([target, ...distractors]);
    const qId = `checkpoint_${moduleId}_${batchLabel}_${target}_${idx}`;
    const qOptions = labels.map((label) => ({
      _id: `${qId}_opt_${label}`,
      label,
    }));
    const correctOption = qOptions.find((option) => option.label === target) ?? qOptions[0];
    return {
      _id: qId,
      prompt: 'Identify the Braille pattern',
      questionType: isNumbers ? 'number' : 'letter',
      braillePattern: [item.braillePattern],
      options: qOptions,
      marks: 1,
      explanation: item.explanation,
      targetCharacter: target,
      correctOptionId: correctOption._id,
    };
  });

  return {
    id: `checkpoint_${moduleId}_${batchLabel}`,
    title: isNumbers ? `Quick Check: Numbers ${batchLabel}` : `Quick Check: Letters ${batchLabel}`,
    batchLabel,
    questions,
  };
}

const FALLBACK_DISTRACTORS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Builds a checkpoint quiz for a completed batch of alphabet items (e.g. A-E)
 * using the exact TestQuestion / TestQuestionOption schema from the Test tab.
 */
export function buildAlphabetCheckpointQuiz(
  batchItems: LearnModuleItem[],
  poolItems: LearnModuleItem[],
  options: { shuffleQuestions?: boolean } = {},
): CheckpointQuiz {
  const orderedBatch = options.shuffleQuestions
    ? shuffleArray(batchItems)
    : [...batchItems];

  const poolChars = Array.from(
    new Set(
      [...batchItems, ...poolItems, ...FALLBACK_DISTRACTORS.map((c) => ({ character: c }))]
        .map((item) => item.character.trim().toUpperCase())
        .filter((ch) => /^[A-Z]$/.test(ch)),
    ),
  );

  const firstChar = batchItems[0]?.character ?? 'A';
  const lastChar = batchItems[batchItems.length - 1]?.character ?? firstChar;
  const batchLabel =
    firstChar === lastChar ? `${firstChar}` : `${firstChar}–${lastChar}`;

  const questions: CheckpointQuestion[] = orderedBatch.map((item, idx) => {
    const target = item.character.trim().toUpperCase();
    const distractorCandidates = poolChars.filter((c) => c !== target);
    const chosenDistractors = shuffleArray(distractorCandidates).slice(0, 3);
    const optionLabels = shuffleArray([target, ...chosenDistractors]);

    const qId = `checkpoint_${batchLabel}_${target}_${idx}`;
    const qOptions: TestQuestionOption[] = optionLabels.map((lbl) => ({
      _id: `${qId}_opt_${lbl}`,
      label: lbl,
    }));

    const correctOpt = qOptions.find((o) => o.label === target) ?? qOptions[0];

    return {
      _id: qId,
      prompt: 'Identify the Braille pattern',
      questionType: 'letter',
      braillePattern: [item.braillePattern],
      options: qOptions,
      marks: 1,
      explanation:
        item.explanation ||
        `Letter ${target} uses Braille dots ${item.braillePattern.join(', ')}.`,
      targetCharacter: target,
      correctOptionId: correctOpt._id,
    };
  });

  return {
    id: `checkpoint_${batchLabel}`,
    title: `Quick Check: Letters ${batchLabel}`,
    batchLabel,
    questions,
  };
}

export function validateCheckpointAnswer(
  question: CheckpointQuestion,
  selectedOptionId: string | null | undefined,
): {
  isAnswered: boolean;
  isCorrect: boolean;
  selectedLabel: string | null;
  correctLabel: string;
} {
  const correctOpt = question.options.find(
    (o) => o._id === question.correctOptionId,
  );
  const selectedOpt = selectedOptionId
    ? question.options.find((o) => o._id === selectedOptionId)
    : undefined;

  return {
    isAnswered: Boolean(selectedOpt),
    isCorrect: Boolean(selectedOpt && selectedOpt._id === question.correctOptionId),
    selectedLabel: selectedOpt?.label ?? null,
    correctLabel: correctOpt?.label ?? question.targetCharacter,
  };
}

export function getVoiceMatchFeedback(
  matched: boolean,
  spokenRaw: string,
  matchedLabel: string | null,
  voiceLanguage: VoiceLanguage,
): { uiText: string; spokenText: string } {
  if (matched && matchedLabel) {
    const uiText =
      voiceLanguage === 'Marathi'
        ? `ऐकले: "${spokenRaw}". निवडलेला पर्याय: "${matchedLabel}".`
        : voiceLanguage === 'Hindi'
          ? `सुना गया: "${spokenRaw}"। चुना गया विकल्प: "${matchedLabel}"।`
          : `I heard "${spokenRaw}". Selected option: "${matchedLabel}".`;

    const spokenText =
      voiceLanguage === 'Marathi'
        ? `मी ऐकले ${matchedLabel}. तुमचे उत्तर निवडले आहे.`
        : voiceLanguage === 'Hindi'
          ? `मैंने सुना ${matchedLabel}। आपका उत्तर चुन लिया गया है।`
          : `I heard ${matchedLabel}. Your answer has been selected.`;

    return { uiText, spokenText };
  }

  const uiText =
    voiceLanguage === 'Marathi'
      ? `ऐकले: "${spokenRaw}", पण पर्याय जुळला नाही. कृपया पुन्हा बोला.`
      : voiceLanguage === 'Hindi'
        ? `सुना गया: "${spokenRaw}", लेकिन कोई विकल्प मेल नहीं खाया। कृपया दोबारा बोलें।`
        : `Heard "${spokenRaw}", but it did not match an option. Please repeat.`;

  const spokenText =
    voiceLanguage === 'Marathi'
      ? 'कृपया तुमचे उत्तर पुन्हा सांगा.'
      : voiceLanguage === 'Hindi'
        ? 'कृपया अपना उत्तर दोहराएं।'
        : 'Please repeat your answer.';

  return { uiText, spokenText };
}
