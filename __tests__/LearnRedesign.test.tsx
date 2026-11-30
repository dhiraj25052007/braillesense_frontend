/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { PermissionsAndroid } from 'react-native';

import {
  BLE_CHARACTERISTIC_UUID,
  BLE_DEVICE_NAME,
  BLE_SERVICE_UUID,
} from '../src/constants/ble';
import type { Lesson, LearningModuleStatus } from '../src/types';

// ─── Mocks ───────────────────────────────────────────────────────────────────

const mockWriteWithResponse = jest.fn();
const mockDiscoverAll = jest.fn();
const mockCharacteristicsForService = jest.fn();
const mockCancelDeviceConnection = jest.fn();
const mockStopDeviceScan = jest.fn();
const mockState = jest.fn();

const mockDevice: any = {
  id: '11:22:33:44:55:66',
  name: BLE_DEVICE_NAME,
  localName: BLE_DEVICE_NAME,
  serviceUUIDs: [BLE_SERVICE_UUID],
  connect: jest.fn(async (): Promise<any> => mockDevice),
  discoverAllServicesAndCharacteristics: mockDiscoverAll,
  characteristicsForService: mockCharacteristicsForService,
  monitorCharacteristicForService: jest.fn(() => ({ remove: jest.fn() })),
  onDisconnected: jest.fn(() => ({ remove: jest.fn() })),
  writeCharacteristicWithResponseForService: mockWriteWithResponse,
  writeCharacteristicWithoutResponseForService: jest.fn(),
};

jest.mock('react-native-ble-plx', () => ({
  BleManager: jest.fn().mockImplementation(() => ({
    state: mockState,
    onStateChange: jest.fn((cb: (s: string) => void, emit: boolean) => {
      if (emit) cb('PoweredOn');
      return { remove: jest.fn() };
    }),
    startDeviceScan: jest.fn((_u: any, _o: any, cb: (e: any, d: any) => void) => {
      cb(null, mockDevice);
    }),
    stopDeviceScan: mockStopDeviceScan,
    cancelDeviceConnection: mockCancelDeviceConnection,
  })),
}));

const mockSpeakLessonItem = jest.fn().mockResolvedValue(undefined);
const mockStopSpeaking = jest.fn().mockResolvedValue(undefined);
const mockSpeakTestFeedback = jest.fn().mockResolvedValue(undefined);
const mockSpeakTestResult = jest.fn().mockResolvedValue(undefined);
const mockStartListening = jest.fn().mockResolvedValue({ success: true });
const mockStopListening = jest.fn().mockResolvedValue(undefined);
const mockDestroySttListeners = jest.fn().mockResolvedValue(undefined);
let mockSttCallbacks: {
  onResult: (text: string) => void;
  onError: (error: string) => void;
  onEnd?: () => void;
} | null = null;
jest.mock('../src/services/voiceService', () => {
  const actual = jest.requireActual('../src/services/voiceService');
  return {
    ...actual,
    getSavedVoiceLanguage: jest.fn().mockResolvedValue('English'),
    saveVoiceLanguage: jest.fn().mockResolvedValue(undefined),
    speakLessonItem: (...args: any[]) => mockSpeakLessonItem(...args),
    stopSpeaking: (...args: any[]) => mockStopSpeaking(...args),
    speakTestFeedback: (...args: any[]) => mockSpeakTestFeedback(...args),
    speakTestResult: (...args: any[]) => mockSpeakTestResult(...args),
    isSttAvailable: jest.fn().mockReturnValue(true),
    initialiseSttListeners: jest.fn((callbacks: typeof mockSttCallbacks) => {
      mockSttCallbacks = callbacks;
    }),
    destroySttListeners: (...args: any[]) => {
      mockSttCallbacks = null;
      return mockDestroySttListeners(...args);
    },
    startListening: (...args: any[]) => mockStartListening(...args),
    stopListening: (...args: any[]) => mockStopListening(...args),
  };
});

import { BleProvider } from '../src/context/BleContext';
import { bleService } from '../src/services/bleService';
import { LearnScreen } from '../src/screens/user/LearnScreen';
import { IntegratedTestScreen } from '../src/components/learn/IntegratedTestScreen';
import { buildLearnModules } from '../src/constants/learnModules';
import { encodeAlphabetToByte } from '../src/services/brailleEncoder';
import { buildCheckpointQuiz } from '../src/services/quizSession';
import { getVoiceLocale } from '../src/services/voiceService';

jest.setTimeout(20000);

const flushPromises = () =>
  new Promise<void>((resolve) => setTimeout(resolve, 30));

const waitForAutoListen = () =>
  new Promise<void>((resolve) => setTimeout(resolve, 300));

const ALPHABETS_A_TO_G: Lesson = {
  _id: 'lesson-alpha-7',
  title: 'Grade 1 Alphabets',
  description: 'A through G',
  language: 'English',
  category: 'Letters',
  difficulty: 'Beginner',
  isPublished: true,
  content: [
    { character: 'A', braillePattern: [1], explanation: 'Dot 1' },
    { character: 'B', braillePattern: [1, 2], explanation: 'Dots 1 and 2' },
    { character: 'C', braillePattern: [1, 4], explanation: 'Dots 1 and 4' },
    { character: 'D', braillePattern: [1, 4, 5], explanation: 'Dots 1, 4, 5' },
    { character: 'E', braillePattern: [1, 5], explanation: 'Dots 1 and 5' },
    { character: 'F', braillePattern: [1, 2, 4], explanation: 'Dots 1, 2, 4' },
    { character: 'G', braillePattern: [1, 2, 4, 5], explanation: 'Dots 1, 2, 4, 5' },
  ],
};

function findPressableByText(
  root: ReactTestRenderer.ReactTestInstance,
  labelSubstring: string,
) {
  return root.findAll(
    (node) =>
      typeof node.props?.onPress === 'function' &&
      node.findAll(
        (child) =>
          (typeof child.props?.children === 'string' &&
            child.props.children.includes(labelSubstring)) ||
          (Array.isArray(child.props?.children) &&
            child.props.children.join('').includes(labelSubstring)),
      ).length > 0,
  )[0];
}

function collectAllText(root: ReactTestRenderer.ReactTestInstance): string {
  return root
    .findAll((node) => node.props && node.props.children !== undefined)
    .map((node) => {
      const c = node.props.children;
      if (typeof c === 'string' || typeof c === 'number') return String(c);
      if (Array.isArray(c)) {
        return c
          .filter((x) => typeof x === 'string' || typeof x === 'number')
          .join('');
      }
      return '';
    })
    .join(' | ');
}

describe('Learn Module Redesign', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockSttCallbacks = null;
    jest
      .spyOn(PermissionsAndroid, 'requestMultiple')
      .mockResolvedValue({
        [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN]:
          PermissionsAndroid.RESULTS.GRANTED,
        [PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]:
          PermissionsAndroid.RESULTS.GRANTED,
      } as any);
    mockState.mockResolvedValue('PoweredOn');
    mockDiscoverAll.mockResolvedValue(mockDevice);
    mockCharacteristicsForService.mockResolvedValue([
      {
        uuid: BLE_CHARACTERISTIC_UUID,
        isWritableWithResponse: true,
        isWritableWithoutResponse: false,
        isNotifiable: true,
        isIndicatable: false,
      },
    ]);
    mockWriteWithResponse.mockResolvedValue({});
    mockCancelDeviceConnection.mockResolvedValue(mockDevice);
    mockStopDeviceScan.mockResolvedValue(undefined);
    await bleService.disconnect();
  });

  test('keeps Prologue to its three required items and builds all Grade 1 digits from A-J patterns', () => {
    const modules = buildLearnModules([]);
    const prologue = modules.find((module) => module.id === 'prologue');
    const numbers = modules.find((module) => module.id === 'numbers');

    expect(prologue?.items.map((item) => item.id)).toEqual([
      'prologue_tactile_sensitivity',
      'prologue_grid_introduction',
      'prologue_how_to_read',
    ]);
    expect(numbers?.items.map((item) => item.character)).toEqual([
      '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
    ]);

    for (const item of numbers?.items ?? []) {
      const letter = item.character === '0' ? 'J' : String.fromCharCode(64 + Number(item.character));
      const byte = encodeAlphabetToByte(letter) ?? 0;
      const expectedDots = [1, 2, 3, 4, 5, 6].filter(
        (dot) => Math.floor(byte / 2 ** (dot - 1)) % 2 === 1,
      );
      expect(item.braillePattern).toEqual(expectedDots);
    }
  });

  test('localizes lessons and Prologue without changing Grade 1 item identity or patterns', () => {
    const translatedLesson: Lesson = {
      _id: 'localized-alphabets',
      title: 'Grade 1 Alphabets',
      description: 'English Grade 1 letters',
      language: 'English',
      translations: {
        hi: {
          title: 'अंग्रेज़ी वर्णमाला',
          description: 'अंग्रेज़ी ग्रेड 1 के अक्षर',
        },
        mr: {
          title: 'इंग्रजी वर्णमाला',
          description: 'इंग्रजी ग्रेड १ मधील अक्षरे',
        },
      },
      category: 'Letters',
      difficulty: 'Beginner',
      isPublished: true,
      content: [
        {
          character: 'A',
          braillePattern: [6],
          explanation: 'English A explanation',
          translations: {
            hi: { explanation: 'हिंदी में अक्षर A' },
            mr: { explanation: 'मराठीत अक्षर A' },
          },
        },
        {
          character: 'B',
          braillePattern: [6],
          explanation: 'English B explanation',
          translations: { hi: { explanation: '  ' } },
        },
        { character: 'C', braillePattern: [6], explanation: '' },
      ],
    };
    const english = buildLearnModules([translatedLesson], 'English');
    const hindi = buildLearnModules([translatedLesson], 'Hindi');
    const marathi = buildLearnModules([translatedLesson], 'Marathi');
    const getModule = (modules: ReturnType<typeof buildLearnModules>, id: string) =>
      modules.find((module) => module.id === id)!;
    const letters = [english, hindi, marathi].map((modules) =>
      getModule(modules, 'alphabets').items,
    );

    expect(letters[0][0].explanation).toBe('English A explanation');
    expect(letters[1][0].explanation).toBe('हिंदी में अक्षर A');
    expect(letters[2][0].explanation).toBe('मराठीत अक्षर A');
    expect(letters[1][1].explanation).toBe('English B explanation');
    expect(letters[2][1].explanation).toBe('English B explanation');
    expect(letters[1][0].subtitle).toBe('अंग्रेज़ी वर्णमाला');
    expect(letters[2][0].subtitle).toBe('इंग्रजी वर्णमाला');
    expect(letters[1][2].explanation).toContain(
      'अंग्रेज़ी ग्रेड 1 ब्रेल में अक्षर C के लिए बिंदु 1, 4',
    );
    expect(letters[2][2].explanation).toContain(
      'इंग्रजी ग्रेड १ ब्रेलमध्ये C अक्षरासाठी बिंदू 1, 4',
    );

    const prologues = [english, hindi, marathi].map((modules) =>
      getModule(modules, 'prologue').items,
    );
    expect(prologues[1][0].explanation).not.toBe(prologues[0][0].explanation);
    expect(prologues[1][0].guidanceSteps?.[0]).not.toBe(
      prologues[0][0].guidanceSteps?.[0],
    );
    expect(prologues[2][0].explanation).not.toBe(prologues[0][0].explanation);

    const expectedBytes: Record<string, number> = {
      A: 0x01, B: 0x03, C: 0x09, D: 0x19, E: 0x11, F: 0x0b, G: 0x1b,
      H: 0x13, I: 0x0a, J: 0x1a, K: 0x05, L: 0x07, M: 0x0d, N: 0x1d,
      O: 0x15, P: 0x0f, Q: 0x1f, R: 0x17, S: 0x0e, T: 0x1e, U: 0x25,
      V: 0x27, W: 0x3a, X: 0x2d, Y: 0x3d, Z: 0x35,
    };
    const letterPatterns = (items: typeof letters[number]) =>
      items.map((item) => [
        item.character,
        item.braillePattern.reduce((byte, dot) => byte + 2 ** (dot - 1), 0),
      ]);
    expect(letterPatterns(letters[0])).toEqual(
      Object.entries(expectedBytes),
    );
    expect(letterPatterns(letters[1])).toEqual(letterPatterns(letters[0]));
    expect(letterPatterns(letters[2])).toEqual(letterPatterns(letters[0]));

    const expectedDigits = [
      ['0', 0x1a], ['1', 0x01], ['2', 0x03], ['3', 0x09], ['4', 0x19],
      ['5', 0x11], ['6', 0x0b], ['7', 0x1b], ['8', 0x13], ['9', 0x0a],
    ];
    const digitPatterns = (modules: ReturnType<typeof buildLearnModules>) =>
      getModule(modules, 'numbers').items.map((item) => [
        item.character,
        item.braillePattern.reduce((byte, dot) => byte + 2 ** (dot - 1), 0),
      ]);
    expect(digitPatterns(english)).toEqual(expectedDigits);
    expect(digitPatterns(hindi)).toEqual(expectedDigits);
    expect(digitPatterns(marathi)).toEqual(expectedDigits);
    expect(getModule(hindi, 'numbers').items[0].explanation).toContain('संख्या 0');
    expect(getModule(marathi, 'numbers').items[0].explanation).toContain('0 संख्येसाठी');
  });

  test('maps TTS and STT language names to the existing speech locales', () => {
    expect(getVoiceLocale('English')).toBe('en-US');
    expect(getVoiceLocale('Hindi')).toBe('hi-IN');
    expect(getVoiceLocale('Marathi')).toBe('mr-IN');
  });

  test('updates displayed and spoken Learn explanations when the profile language changes', async () => {
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
    const makeTree = (preferredLanguage: 'Hindi' | 'Marathi') => (
      <BleProvider>
        <LearnScreen
          lessons={[]}
          loading={false}
          errorMessage=""
          onRetry={jest.fn()}
          completedItems={[]}
          onToggleComplete={jest.fn()}
          preferredLanguage={preferredLanguage}
          initialModuleId="alphabets"
          moduleStatuses={[
            { id: 'alphabets', completed: false, unlocked: true },
          ]}
        />
      </BleProvider>
    );

    try {
      await ReactTestRenderer.act(async () => {
        renderer = ReactTestRenderer.create(makeTree('Hindi'));
        await flushPromises();
      });
      await ReactTestRenderer.act(async () => {
        await waitForAutoListen();
      });
      const hindiExplanation =
        'अंग्रेज़ी ग्रेड 1 ब्रेल में अक्षर A के लिए बिंदु 1 उभरे होते हैं।';
      expect(collectAllText(renderer!.root)).toContain(hindiExplanation);
      expect(mockSpeakLessonItem).toHaveBeenLastCalledWith(
        'A',
        hindiExplanation,
        'Hindi',
      );

      await ReactTestRenderer.act(async () => {
        renderer!.update(makeTree('Marathi'));
        await flushPromises();
      });
      await ReactTestRenderer.act(async () => {
        await waitForAutoListen();
      });
      const marathiExplanation =
        'इंग्रजी ग्रेड १ ब्रेलमध्ये A अक्षरासाठी बिंदू 1 उंच असतात.';
      expect(collectAllText(renderer!.root)).toContain(marathiExplanation);
      expect(mockSpeakLessonItem).toHaveBeenLastCalledWith(
        'A',
        marathiExplanation,
        'Marathi',
      );
    } finally {
      if (renderer) {
        await ReactTestRenderer.act(async () => {
          renderer?.unmount();
          await flushPromises();
        });
      }
    }
  });

  test('uses the profile language for checkpoint instructions and recognition', async () => {
    const alphabetItems = buildLearnModules([], 'Hindi')
      .find((module) => module.id === 'alphabets')!.items;
    const quiz = buildCheckpointQuiz(alphabetItems.slice(0, 5), 'alphabets');
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
    const makeTree = (
      preferredLanguage: 'Hindi' | 'Marathi',
      physicalCommand?: { command: 'REPEAT'; nonce: number },
    ) => (
      <BleProvider>
        <IntegratedTestScreen
          quiz={quiz}
          preferredLanguage={preferredLanguage}
          nextItemLabel="F"
          onCompleteTest={jest.fn()}
          onExitTest={jest.fn()}
          physicalCommand={physicalCommand}
        />
      </BleProvider>
    );

    try {
      await ReactTestRenderer.act(async () => {
        renderer = ReactTestRenderer.create(makeTree('Hindi'));
        await flushPromises();
      });
      await ReactTestRenderer.act(async () => {
        await waitForAutoListen();
      });
      expect(mockSpeakTestFeedback).toHaveBeenCalledWith(
        'सामने दिए गए अक्षर को पहचानें।',
        'Hindi',
      );
      expect(mockStartListening).toHaveBeenCalledWith('Hindi');

      await ReactTestRenderer.act(async () => {
        renderer!.update(makeTree('Marathi', { command: 'REPEAT', nonce: 1 }));
        await flushPromises();
      });
      await ReactTestRenderer.act(async () => {
        await flushPromises();
      });
      expect(mockSpeakTestFeedback).toHaveBeenLastCalledWith(
        'समोरचे अक्षर ओळखा.',
        'Marathi',
      );
      expect(mockStartListening).toHaveBeenLastCalledWith('Marathi');
    } finally {
      if (renderer) {
        await ReactTestRenderer.act(async () => {
          renderer?.unmount();
          await flushPromises();
        });
      }
    }
  });

  test('ignores a recognition result from the previous checkpoint question', async () => {
    const alphabetItems = buildLearnModules([], 'Hindi')
      .find((module) => module.id === 'alphabets')!.items;
    const quiz = buildCheckpointQuiz(alphabetItems.slice(0, 5), 'alphabets');
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
    const makeTree = (physicalCommand?: {
      command: 'NEXT';
      nonce: number;
    }) => (
      <BleProvider>
        <IntegratedTestScreen
          quiz={quiz}
          preferredLanguage="Hindi"
          nextItemLabel="F"
          onCompleteTest={jest.fn()}
          onExitTest={jest.fn()}
          physicalCommand={physicalCommand}
        />
      </BleProvider>
    );

    try {
      await ReactTestRenderer.act(async () => {
        renderer = ReactTestRenderer.create(makeTree());
        await flushPromises();
      });
      await ReactTestRenderer.act(async () => {
        await waitForAutoListen();
      });
      expect(mockSttCallbacks).not.toBeNull();

      await ReactTestRenderer.act(async () => {
        renderer!.update(makeTree({ command: 'NEXT', nonce: 1 }));
        await flushPromises();
      });
      await ReactTestRenderer.act(async () => {
        await flushPromises();
      });
      expect(collectAllText(renderer!.root)).toContain(
        quiz.questions[1].targetCharacter,
      );

      expect(mockSpeakTestFeedback).toHaveBeenLastCalledWith(
        'यह प्रश्न छोड़ दिया गया। आइए अगले प्रश्न पर चलें।',
        'Hindi',
      );
      mockSpeakTestFeedback.mockClear();
      await ReactTestRenderer.act(async () => {
        mockSttCallbacks?.onResult(quiz.questions[0].targetCharacter);
        await flushPromises();
      });
      expect(mockSpeakTestFeedback).not.toHaveBeenCalled();
      expect(collectAllText(renderer!.root)).not.toContain('I heard');
    } finally {
      if (renderer) {
        await ReactTestRenderer.act(async () => {
          renderer?.unmount();
          await flushPromises();
        });
      }
    }
  });

  test('renders all 7 modules in exact order on LearnModuleGrid and handles missing content honestly', async () => {
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
    try {
      await ReactTestRenderer.act(async () => {
        renderer = ReactTestRenderer.create(
          <BleProvider>
            <LearnScreen
              lessons={[ALPHABETS_A_TO_G]}
              loading={false}
              errorMessage=""
              onRetry={jest.fn()}
              completedItems={['lesson-alpha-7_A', 'lesson-alpha-7_B']}
              onToggleComplete={jest.fn()}
            />
          </BleProvider>,
        );
        await flushPromises();
      });

      const fullText = collectAllText(renderer!.root);
      expect(fullText).toContain('Learn Braille');
      expect(findPressableByText(renderer!.root, 'Alphabets').props.disabled).toBe(true);

      const expectedOrder = [
        'Prologue',
        'Alphabets',
        'Numbers',
        'Small Words',
        'Math Symbols',
        'Punctuation',
        'Grade 2 Words',
      ];
      let lastPos = -1;
      for (const title of expectedOrder) {
        const idx = fullText.indexOf(title);
        expect(idx).toBeGreaterThan(lastPos);
        lastPos = idx;
      }

      // Alphabets shows all 26 Grade 1 letters
      expect(fullText).toContain('2/26');

      // Select Math Symbols -> clearly identifies missing content
      const mathCard = findPressableByText(renderer!.root, 'Math Symbols');
      await ReactTestRenderer.act(async () => {
        mathCard.props.onPress();
        await flushPromises();
      });

      const mathText = collectAllText(renderer!.root);
      expect(mathText).toContain('Math Symbols Content Not Available Yet');

      // Return to module grid and open Prologue -> shows guided lessons without BLE writes
      const backBtn = findPressableByText(renderer!.root, '← Modules');
      await ReactTestRenderer.act(async () => {
        backBtn.props.onPress();
        await flushPromises();
      });

      const prologueCard = findPressableByText(renderer!.root, 'Prologue');
      await ReactTestRenderer.act(async () => {
        prologueCard.props.onPress();
        await flushPromises();
      });

      const prologueText = collectAllText(renderer!.root);
      expect(prologueText).toContain('Touch Warm-Up');
      expect(prologueText).toContain('Increasing tactile sensitivity');
      expect(
        renderer!.root.findByProps({
          accessibilityLabel: 'Toggle Braille dot 1',
        }).props.accessibilityRole,
      ).toBe('checkbox');
      expect(mockWriteWithResponse).not.toHaveBeenCalled();
    } finally {
      if (renderer) {
        await ReactTestRenderer.act(async () => {
          renderer?.unmount();
          await flushPromises();
        });
      }
    }
  });

  test('sends the Grade 1 number sign and digit as two ordered BLE cells', async () => {
    const moduleStatuses: LearningModuleStatus[] = [
      { id: 'numbers', completed: false, unlocked: true },
    ];
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;

    try {
      await ReactTestRenderer.act(async () => {
        await bleService.connect();
        renderer = ReactTestRenderer.create(
          <BleProvider>
            <LearnScreen
              lessons={[]}
              loading={false}
              errorMessage=""
              onRetry={jest.fn()}
              completedItems={[]}
              onToggleComplete={jest.fn()}
              moduleStatuses={moduleStatuses}
            />
          </BleProvider>,
        );
        await flushPromises();
      });

      const numberCard = findPressableByText(renderer!.root, 'Numbers');
      await ReactTestRenderer.act(async () => {
        numberCard.props.onPress();
        await flushPromises();
      });
      await flushPromises();
      expect(mockWriteWithResponse).toHaveBeenNthCalledWith(
        1,
        BLE_SERVICE_UUID,
        BLE_CHARACTERISTIC_UUID,
        'PA==',
      );
      expect(mockWriteWithResponse).toHaveBeenNthCalledWith(
        2,
        BLE_SERVICE_UUID,
        BLE_CHARACTERISTIC_UUID,
        'Gg==',
      );
    } finally {
      if (renderer) {
        await ReactTestRenderer.act(async () => {
          renderer?.unmount();
          await flushPromises();
        });
      }
      await bleService.disconnect();
    }
  });

  test('tracks only populated modules after their source lesson is verified', async () => {
    let resolveVerification: ((lesson: Lesson | null) => void) | undefined;
    const verification = new Promise<Lesson | null>((resolve) => {
      resolveVerification = resolve;
    });
    const onVerifyLesson = jest.fn(() => verification);
    const onLearningActivityChange = jest.fn();
    const onLearningInteraction = jest.fn();
    const moduleStatuses: LearningModuleStatus[] = [
      { id: 'alphabets', completed: false, unlocked: true },
    ];
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;

    try {
      await ReactTestRenderer.act(async () => {
        renderer = ReactTestRenderer.create(
          <BleProvider>
            <LearnScreen
              lessons={[ALPHABETS_A_TO_G]}
              loading={false}
              errorMessage=""
              onRetry={jest.fn()}
              completedItems={[]}
              onToggleComplete={jest.fn()}
              onVerifyLesson={onVerifyLesson}
              moduleStatuses={moduleStatuses}
              onLearningActivityChange={onLearningActivityChange}
              onLearningInteraction={onLearningInteraction}
            />
          </BleProvider>,
        );
        await flushPromises();
      });

      await ReactTestRenderer.act(async () => {
        findPressableByText(renderer!.root, 'Math Symbols').props.onPress();
        await flushPromises();
      });
      expect(onLearningActivityChange).not.toHaveBeenCalledWith('math_symbols');
      expect(onLearningInteraction).not.toHaveBeenCalledWith('math_symbols');

      await ReactTestRenderer.act(async () => {
        findPressableByText(renderer!.root, '← Modules').props.onPress();
        await flushPromises();
      });
      await ReactTestRenderer.act(async () => {
        findPressableByText(renderer!.root, 'Alphabets').props.onPress();
        await flushPromises();
      });
      expect(onLearningActivityChange).not.toHaveBeenCalledWith('alphabets');
      expect(onLearningInteraction).not.toHaveBeenCalledWith('alphabets');

      await ReactTestRenderer.act(async () => {
        resolveVerification?.(ALPHABETS_A_TO_G);
        await flushPromises();
      });
      expect(onLearningActivityChange).toHaveBeenCalledWith('alphabets');
      expect(onLearningInteraction).toHaveBeenCalledWith('alphabets');
    } finally {
      if (renderer) {
        await ReactTestRenderer.act(async () => {
          renderer?.unmount();
          await flushPromises();
        });
      }
    }
  });

  test('marks left item as learnt on Next (not on open or Previous), triggers 5-alphabet test after E, and continues to F with BLE & STT', async () => {
    const markedLog: string[] = [];
    let completedItemsState: string[] = [];
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
    const moduleStatuses: LearningModuleStatus[] = [
      { id: 'alphabets', completed: false, unlocked: true },
    ];

    const handleMarkComplete = (id: string) => {
      if (!completedItemsState.includes(id)) {
        completedItemsState = [...completedItemsState, id];
        markedLog.push(id);
        rerender();
      }
    };

    const makeTree = () => (
      <BleProvider>
        <LearnScreen
          lessons={[ALPHABETS_A_TO_G]}
          loading={false}
          errorMessage=""
          onRetry={jest.fn()}
          completedItems={completedItemsState}
          moduleStatuses={moduleStatuses}
          onToggleComplete={handleMarkComplete}
          onMarkComplete={handleMarkComplete}
        />
      </BleProvider>
    );

    const rerender = () => {
      renderer?.update(makeTree());
    };

    try {
      await ReactTestRenderer.act(async () => {
        renderer = ReactTestRenderer.create(makeTree());
        await flushPromises();
      });

      await ReactTestRenderer.act(async () => {
        await bleService.connect();
        await flushPromises();
      });

      // Open Alphabets module
      const alphaCard = findPressableByText(renderer!.root, 'Alphabets');
      await ReactTestRenderer.act(async () => {
        alphaCard.props.onPress();
        await flushPromises();
      });

      // Opening A does NOT mark A as learnt, and sends 'AQ==' once
      expect(completedItemsState).toEqual([]);
      expect(mockWriteWithResponse).toHaveBeenCalledTimes(1);
      expect(mockWriteWithResponse).toHaveBeenLastCalledWith(
        BLE_SERVICE_UUID,
        BLE_CHARACTERISTIC_UUID,
        'AQ==',
      );

      // Move A -> B (marks A)
      await ReactTestRenderer.act(async () => {
        findPressableByText(renderer!.root, 'Next').props.onPress();
        await flushPromises();
      });
      expect(completedItemsState).toEqual(['lesson-alpha-7_A']);

      // Press Previous B -> A (must NOT mark B as learnt)
      await ReactTestRenderer.act(async () => {
        findPressableByText(renderer!.root, 'Previous').props.onPress();
        await flushPromises();
      });
      expect(completedItemsState).toEqual(['lesson-alpha-7_A']);

      // Advance A -> B -> C -> D -> E -> trigger 5-alphabet test!
      for (const expectedIndex of [1, 2, 3, 4]) {
        await ReactTestRenderer.act(async () => {
          findPressableByText(renderer!.root, 'Next').props.onPress();
          await flushPromises();
        });
        expect(
          collectAllText(renderer!.root),
        ).toContain(`Item ${expectedIndex + 1} of 26`);
      }

      // Now on E (Item 5 of 26): A, B, C, D are learnt; E is NOT learnt yet
      expect(completedItemsState).toEqual([
        'lesson-alpha-7_A',
        'lesson-alpha-7_B',
        'lesson-alpha-7_C',
        'lesson-alpha-7_D',
      ]);

      mockWriteWithResponse.mockClear();

      // Press Next on E -> marks E as learnt and opens IntegratedTestScreen inside Learn!
      await ReactTestRenderer.act(async () => {
        findPressableByText(renderer!.root, 'Next').props.onPress();
        await flushPromises();
      });
      await ReactTestRenderer.act(async () => {
        await waitForAutoListen();
      });

      expect(completedItemsState).toEqual([
        'lesson-alpha-7_A',
        'lesson-alpha-7_B',
        'lesson-alpha-7_C',
        'lesson-alpha-7_D',
        'lesson-alpha-7_E',
      ]);

      // Verify we are inside IntegratedTestScreen (F is NOT learnt yet)
      const testText = collectAllText(renderer!.root);
      expect(testText).toContain('Quick Check: Letters A–E');
      expect(testText).toContain('Identify the Braille pattern');

      // Stop TTS was called and STT started for question 1, and 1 BLE write occurred for Q1
      expect(mockStopSpeaking).toHaveBeenCalled();
      expect(mockStartListening).toHaveBeenCalledTimes(1);
      expect(mockWriteWithResponse).toHaveBeenCalledTimes(1);

      // Complete all 5 questions in IntegratedTestScreen using STT voice answers
      const checkpointLetters = ['A', 'B', 'C', 'D', 'E'];
      for (let q = 0; q < checkpointLetters.length; q += 1) {
        const target = checkpointLetters[q];
        const allOptions = renderer!.root.findAll(
          (n) =>
            typeof n.props?.onPress === 'function' &&
            n.findAll(
              (c) =>
                typeof c.props?.children === 'string' &&
                /^[A-Z]$/.test(c.props.children),
            ).length > 0,
        );
        const targetOption = allOptions.find((node) =>
          node.findAll(
            (c) =>
              typeof c.props?.children === 'string' &&
              c.props.children === target,
          ).length > 0,
        );
        expect(targetOption).toBeDefined();

        await ReactTestRenderer.act(async () => {
          targetOption!.props.onPress();
          await flushPromises();
        });

        const checkButton = renderer!.root.findAll(
          (n) =>
            typeof n.props?.onPress === 'function' &&
            n.findAll(
              (c) =>
                typeof c.props?.children === 'string' &&
                c.props.children === 'Check Answer',
            ).length > 0,
        )[0];
        expect(checkButton).toBeDefined();
        await ReactTestRenderer.act(async () => {
          checkButton.props.onPress();
          await flushPromises();
        });

        const nextBtn = renderer!.root.findAll(
          (n) =>
            typeof n.props?.onPress === 'function' &&
            n.findAll(
              (c) =>
                typeof c.props?.children === 'string' &&
                (
                  c.props.children.includes('Next Question') ||
                  c.props.children.includes('See Checkpoint Result')
                ),
            ).length > 0,
        )[0];
        expect(nextBtn).toBeDefined();
        await ReactTestRenderer.act(async () => {
          nextBtn.props.onPress();
          await flushPromises();
        });
      }

      // Checkpoint Summary should offer continuing to Letter F
      expect(collectAllText(renderer!.root)).toContain('Checkpoint Complete!');
      const continueToFBtn = findPressableByText(
        renderer!.root,
        'Continue to Letter F',
      );
      expect(continueToFBtn).toBeDefined();

      mockWriteWithResponse.mockClear();

      await ReactTestRenderer.act(async () => {
        continueToFBtn.props.onPress();
        await flushPromises();
      });

      // Returned directly to Alphabets module at F (Item 6 of 26), F not learnt yet!
      const afterFText = collectAllText(renderer!.root);
      expect(afterFText).toContain('Item 6 of 26');
      expect(completedItemsState).not.toContain('lesson-alpha-7_F');
      // BLE transmitted 'F' (0x0B -> Cw==) once
      expect(mockWriteWithResponse).toHaveBeenCalledTimes(1);
      expect(mockWriteWithResponse).toHaveBeenLastCalledWith(
        BLE_SERVICE_UUID,
        BLE_CHARACTERISTIC_UUID,
        'Cw==',
      );

      // Exit module to grid and re-enter -> progress & position F (Item 6 of 26) is preserved!
      await ReactTestRenderer.act(async () => {
        findPressableByText(renderer!.root, '← Modules').props.onPress();
        await flushPromises();
      });
      expect(collectAllText(renderer!.root)).toContain('5/26');

      await ReactTestRenderer.act(async () => {
        findPressableByText(renderer!.root, 'Alphabets').props.onPress();
        await flushPromises();
      });
      expect(collectAllText(renderer!.root)).toContain('Item 6 of 26');
    } finally {
      if (renderer) {
        await ReactTestRenderer.act(async () => {
          renderer?.unmount();
          await flushPromises();
        });
      }
    }
  });
});
