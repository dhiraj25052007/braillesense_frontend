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
import type { Lesson } from '../types';
import type { ImageSourcePropType } from 'react-native';
import { moduleIcons } from '../assets/icons';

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

const PROLOGUE_ITEMS: LearnModuleItem[] = [
  {
    id: 'prologue_tactile_sensitivity',
    character: 'Touch Warm-Up',
    subtitle: 'Increasing tactile sensitivity',
    braillePattern: [1, 2, 3, 4, 5, 6],
    explanation:
      'Gently glide the pad of your index finger from left to right. Keep a light, relaxed touch so your fingertips can feel each raised dot clearly.',
    guidanceSteps: [
      'Rest your index and middle fingertips lightly on the cell.',
      'Move smoothly from left to right without pressing down hard.',
      'Compare raised dots with flat spaces to build touch memory.',
    ],
    supportsBle: true,
  },
  {
    id: 'prologue_grid_introduction',
    character: '6-Dot Grid',
    subtitle: 'Grid introduction',
    braillePattern: [1, 2, 3, 4, 5, 6],
    explanation:
      'Every Braille cell has 6 dot positions arranged in 2 columns and 3 rows. Dots 1, 2, and 3 are on the left; dots 4, 5, and 6 are on the right.',
    guidanceSteps: [
      'Left column (top to bottom): Dot 1, Dot 2, Dot 3.',
      'Right column (top to bottom): Dot 4, Dot 5, Dot 6.',
      'Different combinations of raised dots form letters, numbers, and words.',
    ],
    supportsBle: true,
  },
  {
    id: 'prologue_how_to_read',
    character: 'Read Braille',
    subtitle: 'How to read Braille',
    braillePattern: [1, 2],
    explanation:
      'Read Braille from left to right, one cell at a time. Start by feeling the top dots (1 and 4), then middle (2 and 5), then bottom (3 and 6).',
    guidanceSteps: [
      'Locate the top row first to orient your fingertip in the cell.',
      'Count which dots are raised (for example, dots 1 and 2 make letter B).',
      'Listen to the spoken clue while feeling the pattern to lock it in.',
    ],
    supportsBle: true,
  },
];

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

function buildAlphabetItems(letterLessons: Lesson[]): LearnModuleItem[] {
  const publishedItems = mapLessonsToItems(letterLessons, true);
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
        `Grade 1 Braille letter ${letter} uses dots ${[1, 2, 3, 4, 5, 6]
          .filter((dot) => ((encodedByte ?? 0) & (1 << (dot - 1))) !== 0)
          .join(', ')}.`,
      subtitle: published?.subtitle ?? 'Grade 1 alphabet',
      supportsBle: true,
    };
  });
}

function byteToDots(byte: number): number[] {
  return [1, 2, 3, 4, 5, 6].filter(
    (dot) => Math.floor(byte / 2 ** (dot - 1)) % 2 === 1,
  );
}

function buildNumberItems(numberLessons: Lesson[]): LearnModuleItem[] {
  const publishedItems = mapLessonsToItems(numberLessons, false);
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
        `The number ${digit} uses the Grade 1 number sign followed by the Braille pattern for ${NUMBER_TO_LETTER[digit]}.`,
      subtitle: sourceItem?.subtitle ?? 'Grade 1 number',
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
        explanation: item.explanation,
        subtitle: lesson.title,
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
export function buildLearnModules(lessons: Lesson[]): LearnModuleDefinition[] {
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

  const alphabetItems = buildAlphabetItems(letterLessons);
  const numberItems = buildNumberItems(numberLessons);
  const smallWordItems = mapLessonsToItems(wordLessons, false);
  const mathItems = mapLessonsToItems(mathLessons, false);
  const punctuationItems = mapLessonsToItems(punctuationLessons, false);
  const grade2Items = mapLessonsToItems(grade2Lessons, false);

  return [
    {
      id: 'prologue',
      title: 'Prologue',
      description: 'Tactile sensitivity, 6-dot grid & how to read',
      icon: moduleIcons.prologue,
      cardBg: Colors.yellowLight,
      accentBg: '#FDE49E',
      accentColor: Colors.yellow,
      items: PROLOGUE_ITEMS,
      sourceLessons: [],
      isGuided: true,
    },
    {
      id: 'alphabets',
      title: 'Alphabets',
      description: 'Grade 1 English alphabets A–Z',
      icon: moduleIcons.alphabets,
      cardBg: Colors.purpleLight,
      accentBg: '#D8CEFB',
      accentColor: Colors.purple,
      items: alphabetItems,
      sourceLessons: letterLessons,
      isGuided: false,
      missingContentMessage:
        alphabetItems.length === 0
          ? 'No published Grade 1 Alphabet lessons were found from the backend yet. Please check back or refresh once an administrator publishes alphabet lessons.'
          : undefined,
    },
    {
      id: 'numbers',
      title: 'Numbers',
      description: 'Grade 1 Braille numbers 0–9',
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
      title: 'Small Words',
      description: 'Fruits & Colours',
      icon: moduleIcons.smallWords,
      cardBg: Colors.mint,
      accentBg: '#BEEBD5',
      accentColor: Colors.green,
      items: smallWordItems,
      sourceLessons: wordLessons,
      isGuided: false,
      missingContentMessage:
        smallWordItems.length === 0
          ? 'Small Words lessons (Fruits & Colours) have not been published to the curriculum yet.'
          : undefined,
    },
    {
      id: 'math_symbols',
      title: 'Math Symbols',
      description: 'Mathematical symbols',
      icon: moduleIcons.mathSymbols,
      cardBg: Colors.coralLight,
      accentBg: '#FFCBC0',
      accentColor: Colors.coral,
      items: mathItems,
      sourceLessons: mathLessons,
      isGuided: false,
      missingContentMessage:
        mathItems.length === 0
          ? 'Math Symbols curriculum content is not published yet. Unsupported symbols are not fabricated or sent to the hardware.'
          : undefined,
    },
    {
      id: 'punctuation',
      title: 'Punctuation',
      description: 'Punctuation marks',
      icon: moduleIcons.punctuation,
      cardBg: '#F6E8FF',
      accentBg: '#E7CCFA',
      accentColor: Colors.purple,
      items: punctuationItems,
      sourceLessons: punctuationLessons,
      isGuided: false,
      missingContentMessage:
        punctuationItems.length === 0
          ? 'Punctuation marks curriculum content is not published yet. Refresh once an administrator adds punctuation lessons.'
          : undefined,
    },
    {
      id: 'grade2_words',
      title: 'Grade 2 Words',
      description: 'Simple Grade 2 contractions & words',
      icon: moduleIcons.gradeTwoWords,
      cardBg: '#E8F4F8',
      accentBg: '#CBE6F0',
      accentColor: Colors.blue,
      items: grade2Items,
      sourceLessons: grade2Lessons,
      isGuided: false,
      missingContentMessage:
        grade2Items.length === 0
          ? 'Grade 2 contractions and words curriculum content is not published yet.'
          : undefined,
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
