/**
 * Learn Module definitions and curriculum mapping for the BrailleSense Learn experience.
 *
 * Modules appear in a fixed 7-item order:
 *   1. Prologue
 *   2. Alphabets
 *   3. Numbers
 *   4. Small Words
 *   5. Math Symbols
 *   6. Punctuation
 *   7. Grade 2 Words
 *
 * Uses existing published backend Lesson data wherever available and clearly
 * marks modules whose curriculum content is not yet published.
 */

import { Colors } from '../constants/theme';
import {
  encodeAlphabetToByte,
  normalizeGrade1Alphabet,
} from '../services/brailleEncoder';
import type {
  Lesson,
  LessonItemTranslations,
  LessonTranslations,
  PreferredLanguage,
} from '../types';
import type { ImageSourcePropType } from 'react-native';
import { moduleIcons } from '../assets/icons';
import {
  generatedAlphabetExplanation,
  generatedItemExplanation,
  generatedNumberExplanation,
  getModuleCopy,
  getPrologueCopy,
} from './learnLocales';

export type LearnModuleId =
  | 'prologue'
  | 'alphabets'
  | 'numbers'
  | 'small_words'
  | 'math_symbols'
  | 'punctuation'
  | 'grade2_words';

export type LearnModuleItem = {
  id: string;
  lessonId?: string;
  character: string;
  braillePattern: number[];
  explanation?: string;
  translations?: LessonItemTranslations;
  subtitle?: string;
  guidanceSteps?: string[];
  supportsBle: boolean;
};

export type LearnModuleDefinition = {
  id: LearnModuleId;
  title: string;
  description: string;
  icon: ImageSourcePropType;
  cardBg: string;
  accentBg: string;
  accentColor: string;
  items: LearnModuleItem[];
  sourceLessons: Lesson[];
  isGuided: boolean;
  missingContentMessage?: string;
};

function buildPrologueItems(language: PreferredLanguage): LearnModuleItem[] {
  return [
  {
    id: 'prologue_tactile_sensitivity',
    character: getPrologueCopy(language, 'prologue_tactile_sensitivity').character,
    subtitle: getPrologueCopy(language, 'prologue_tactile_sensitivity').subtitle,
    braillePattern: [1, 2, 3, 4, 5, 6],
    explanation: getPrologueCopy(language, 'prologue_tactile_sensitivity').explanation,
    guidanceSteps: getPrologueCopy(language, 'prologue_tactile_sensitivity').guidanceSteps,
    supportsBle: true,
  },
  {
    id: 'prologue_grid_introduction',
    character: getPrologueCopy(language, 'prologue_grid_introduction').character,
    subtitle: getPrologueCopy(language, 'prologue_grid_introduction').subtitle,
    braillePattern: [1, 2, 3, 4, 5, 6],
    explanation: getPrologueCopy(language, 'prologue_grid_introduction').explanation,
    guidanceSteps: getPrologueCopy(language, 'prologue_grid_introduction').guidanceSteps,
    supportsBle: true,
  },
  {
    id: 'prologue_how_to_read',
    character: getPrologueCopy(language, 'prologue_how_to_read').character,
    subtitle: getPrologueCopy(language, 'prologue_how_to_read').subtitle,
    braillePattern: [1, 2],
    explanation: getPrologueCopy(language, 'prologue_how_to_read').explanation,
    guidanceSteps: getPrologueCopy(language, 'prologue_how_to_read').guidanceSteps,
    supportsBle: true,
  },
  ];
}

const NUMBER_TO_LETTER: Record<string, string> = {
  '1': 'A',
  '2': 'B',
  '3': 'C',
  '4': 'D',
  '5': 'E',
  '6': 'F',
  '7': 'G',
  '8': 'H',
  '9': 'I',
  '0': 'J',
};

const GRADE1_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function localizedText(
  translated: string | undefined,
  english: string | undefined,
): string | undefined {
  return translated?.trim() || english?.trim() || undefined;
}

function translatedExplanation(
  language: PreferredLanguage,
  translations: LessonItemTranslations | undefined,
  english: string | undefined,
): string | undefined {
  const translation = language === 'Hindi'
    ? translations?.hi?.explanation
    : language === 'Marathi'
      ? translations?.mr?.explanation
      : undefined;
  return localizedText(translation, english);
}

function translatedLessonTitle(
  language: PreferredLanguage,
  translations: LessonTranslations | undefined,
  english: string,
): string {
  const translation = language === 'Hindi'
    ? translations?.hi?.title
    : language === 'Marathi'
      ? translations?.mr?.title
      : undefined;
  return localizedText(translation, english) ?? english;
}

function buildAlphabetItems(
  letterLessons: Lesson[],
  language: PreferredLanguage,
): LearnModuleItem[] {
  const publishedItems = mapLessonsToItems(letterLessons, true, language);
  const publishedByLetter = new Map<string, LearnModuleItem>();
  for (const item of publishedItems) {
    const letter = item.character.trim().toUpperCase();
    if (/^[A-Z]$/.test(letter) && !publishedByLetter.has(letter)) {
      publishedByLetter.set(letter, item);
    }
  }

  return GRADE1_LETTERS.map((letter) => {
    const published = publishedByLetter.get(letter);
    const encodedByte = encodeAlphabetToByte(letter);
    return {
      id: published?.id ?? `grade1_alphabet_${letter}`,
      lessonId: published?.lessonId,
      character: letter,
      braillePattern: byteToDots(encodedByte ?? 0),
      explanation:
        published?.explanation ??
        generatedAlphabetExplanation(language, letter, byteToDots(encodedByte ?? 0)),
      translations: published?.translations,
      subtitle: published?.subtitle ?? (language === 'Hindi' ? 'ग्रेड 1 अंग्रेज़ी वर्णमाला' : language === 'Marathi' ? 'ग्रेड १ इंग्रजी वर्णमाला' : 'Grade 1 alphabet'),
      supportsBle: true,
    };
  });
}

function byteToDots(byte: number): number[] {
  return [1, 2, 3, 4, 5, 6].filter(
    (dot) => Math.floor(byte / 2 ** (dot - 1)) % 2 === 1,
  );
}

function buildNumberItems(
  numberLessons: Lesson[],
  language: PreferredLanguage,
): LearnModuleItem[] {
  const publishedItems = mapLessonsToItems(numberLessons, false, language);
  const publishedByDigit = new Map<string, LearnModuleItem>();
  for (const item of publishedItems) {
    if (/^[0-9]$/.test(item.character) && !publishedByDigit.has(item.character)) {
      publishedByDigit.set(item.character, item);
    }
  }

  return Object.keys(NUMBER_TO_LETTER).map((digit) => {
    const sourceItem = publishedByDigit.get(digit);
    const letterByte = encodeAlphabetToByte(NUMBER_TO_LETTER[digit]);
    return {
      id: sourceItem?.id ?? `grade1_number_${digit}`,
      lessonId: sourceItem?.lessonId,
      character: digit,
      braillePattern: byteToDots(letterByte ?? 0),
      explanation:
        sourceItem?.explanation ??
        generatedNumberExplanation(language, digit, NUMBER_TO_LETTER[digit]),
      translations: sourceItem?.translations,
      subtitle: sourceItem?.subtitle ?? (language === 'Hindi' ? 'ग्रेड 1 अंग्रेज़ी संख्या' : language === 'Marathi' ? 'ग्रेड १ इंग्रजी संख्या' : 'Grade 1 number'),
      supportsBle: true,
    };
  });
}

function lessonMatchesKeyword(lesson: Lesson, keywords: string[]): boolean {
  const hay = `${lesson.title} ${lesson.description}`.toLowerCase();
  return keywords.some((kw) => hay.includes(kw));
}

function mapLessonsToItems(
  matchedLessons: Lesson[],
  allowBleForAlphabets: boolean,
  language: PreferredLanguage,
): LearnModuleItem[] {
  const items: LearnModuleItem[] = [];
  for (const lesson of matchedLessons) {
    for (const item of lesson.content ?? []) {
      const alphabet = allowBleForAlphabets
        ? normalizeGrade1Alphabet(item.character)
        : null;
      const alphabetByte = alphabet ? encodeAlphabetToByte(alphabet) : null;
      items.push({
        id: `${lesson._id}_${item.character}`,
        lessonId: lesson._id,
        character: item.character,
        braillePattern: alphabetByte !== null
          ? byteToDots(alphabetByte)
          : Array.isArray(item.braillePattern)
            ? item.braillePattern
            : [],
        explanation: translatedExplanation(language, item.translations, item.explanation)
          ?? (
            (allowBleForAlphabets && normalizeGrade1Alphabet(item.character) !== null) ||
            (lesson.category === 'Numbers' && /^[0-9]$/.test(item.character))
              ? undefined
              : generatedItemExplanation(language, item.character)
          ),
        translations: item.translations,
        subtitle: translatedLessonTitle(language, lesson.translations, lesson.title),
        supportsBle:
          allowBleForAlphabets &&
          normalizeGrade1Alphabet(item.character) !== null,
      });
    }
  }
  return items;
}

/**
 * Builds the ordered list of 7 Learn modules using published backend lessons
 * while keeping unsupported or unpublished modules clearly identified.
 */
export function buildLearnModules(
  lessons: Lesson[],
  language: PreferredLanguage = 'English',
): LearnModuleDefinition[] {
  const safeLessons = Array.isArray(lessons) ? lessons : [];

  const letterLessons = safeLessons.filter((l) => l.category === 'Letters');
  const numberLessons = safeLessons.filter((l) => l.category === 'Numbers');

  const mathLessons = safeLessons.filter((l) =>
    lessonMatchesKeyword(l, ['math', 'symbol', 'plus', 'minus', 'arithmetic']),
  );
  const punctuationLessons = safeLessons.filter((l) =>
    lessonMatchesKeyword(l, ['punctuation', 'comma', 'period', 'question mark']),
  );
  const grade2Lessons = safeLessons.filter((l) =>
    lessonMatchesKeyword(l, ['grade 2', 'grade2', 'contraction']),
  );

  const specializedIds = new Set(
    [...mathLessons, ...punctuationLessons, ...grade2Lessons].map((l) => l._id),
  );
  const wordLessons = safeLessons.filter(
    (l) => l.category === 'Words' && !specializedIds.has(l._id),
  );

  const alphabetItems = buildAlphabetItems(letterLessons, language);
  const numberItems = buildNumberItems(numberLessons, language);
  const smallWordItems = mapLessonsToItems(wordLessons, false, language);
  const mathItems = mapLessonsToItems(mathLessons, false, language);
  const punctuationItems = mapLessonsToItems(punctuationLessons, false, language);
  const grade2Items = mapLessonsToItems(grade2Lessons, false, language);

  const prologue = getModuleCopy(language, 'prologue');
  const alphabets = getModuleCopy(language, 'alphabets');
  const numbers = getModuleCopy(language, 'numbers');
  const smallWords = getModuleCopy(language, 'small_words');
  const mathSymbols = getModuleCopy(language, 'math_symbols');
  const punctuation = getModuleCopy(language, 'punctuation');
  const grade2Words = getModuleCopy(language, 'grade2_words');

  return [
    {
      id: 'prologue',
      title: prologue.title,
      description: prologue.description,
      icon: moduleIcons.prologue,
      cardBg: Colors.yellowLight,
      accentBg: '#FDE49E',
      accentColor: Colors.yellow,
      items: buildPrologueItems(language),
      sourceLessons: [],
      isGuided: true,
    },
    {
      id: 'alphabets',
      title: alphabets.title,
      description: alphabets.description,
      icon: moduleIcons.alphabets,
      cardBg: Colors.purpleLight,
      accentBg: '#D8CEFB',
      accentColor: Colors.purple,
      items: alphabetItems,
      sourceLessons: letterLessons,
      isGuided: false,
      missingContentMessage: alphabetItems.length === 0 ? alphabets.missing : undefined,
    },
    {
      id: 'numbers',
      title: numbers.title,
      description: numbers.description,
      icon: moduleIcons.numbers,
      cardBg: Colors.blueLight,
      accentBg: '#C4E1FC',
      accentColor: Colors.blue,
      items: numberItems,
      sourceLessons: numberLessons,
      isGuided: false,
      missingContentMessage:
        undefined,
    },
    {
      id: 'small_words',
      title: smallWords.title,
      description: smallWords.description,
      icon: moduleIcons.smallWords,
      cardBg: Colors.mint,
      accentBg: '#BEEBD5',
      accentColor: Colors.green,
      items: smallWordItems,
      sourceLessons: wordLessons,
      isGuided: false,
      missingContentMessage: smallWordItems.length === 0 ? smallWords.missing : undefined,
    },
    {
      id: 'math_symbols',
      title: mathSymbols.title,
      description: mathSymbols.description,
      icon: moduleIcons.mathSymbols,
      cardBg: Colors.coralLight,
      accentBg: '#FFCBC0',
      accentColor: Colors.coral,
      items: mathItems,
      sourceLessons: mathLessons,
      isGuided: false,
      missingContentMessage: mathItems.length === 0 ? mathSymbols.missing : undefined,
    },
    {
      id: 'punctuation',
      title: punctuation.title,
      description: punctuation.description,
      icon: moduleIcons.punctuation,
      cardBg: '#F6E8FF',
      accentBg: '#E7CCFA',
      accentColor: Colors.purple,
      items: punctuationItems,
      sourceLessons: punctuationLessons,
      isGuided: false,
      missingContentMessage: punctuationItems.length === 0 ? punctuation.missing : undefined,
    },
    {
      id: 'grade2_words',
      title: grade2Words.title,
      description: grade2Words.description,
      icon: moduleIcons.gradeTwoWords,
      cardBg: '#E8F4F8',
      accentBg: '#CBE6F0',
      accentColor: Colors.blue,
      items: grade2Items,
      sourceLessons: grade2Lessons,
      isGuided: false,
      missingContentMessage: grade2Items.length === 0 ? grade2Words.missing : undefined,
    },
  ];
}

export function getModuleCompletedCount(
  module: LearnModuleDefinition,
  completedItems: string[],
): number {
  if (!module.items.length || !completedItems.length) {
    return 0;
  }
  const doneSet = new Set(completedItems);
  return module.items.filter((item) => doneSet.has(item.id)).length;
}
