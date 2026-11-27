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
  onResult: (t: string) => void;
  onError: (e: string) => void;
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
    initialiseSttListeners: jest.fn((cbs: any) => {
      mockSttCallbacks = cbs;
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
import { buildLearnModules } from '../src/constants/learnModules';
import { encodeAlphabetToByte } from '../src/services/brailleEncoder';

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

      // Alphabets shows 2/7 progress
      expect(fullText).toContain('2/7');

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
      expect(mockWriteWithResponse).not.toHaveBeenCalled();

      await ReactTestRenderer.act(async () => {
        await findPressableByText(renderer!.root, 'Send number sign').props.onPress();
        await flushPromises();
      });
      expect(mockWriteWithResponse).toHaveBeenNthCalledWith(
        1,
        BLE_SERVICE_UUID,
        BLE_CHARACTERISTIC_UUID,
        'PA==',
      );

      await ReactTestRenderer.act(async () => {
        await findPressableByText(renderer!.root, 'Send digit 0').props.onPress();
        await flushPromises();
      });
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
        findPressableByText(renderer!.root, 'Next →').props.onPress();
        await flushPromises();
      });
      expect(completedItemsState).toEqual(['lesson-alpha-7_A']);

      // Press Previous B -> A (must NOT mark B as learnt)
      await ReactTestRenderer.act(async () => {
        findPressableByText(renderer!.root, '← Previous').props.onPress();
        await flushPromises();
      });
      expect(completedItemsState).toEqual(['lesson-alpha-7_A']);

      // Advance A -> B -> C -> D -> E -> trigger 5-alphabet test!
      for (const expectedIndex of [1, 2, 3, 4]) {
        await ReactTestRenderer.act(async () => {
          findPressableByText(renderer!.root, 'Next →').props.onPress();
          await flushPromises();
        });
        expect(
          collectAllText(renderer!.root),
        ).toContain(`Item ${expectedIndex + 1} of 7`);
      }

      // Now on E (Item 5 of 7): A, B, C, D are learnt; E is NOT learnt yet
      expect(completedItemsState).toEqual([
        'lesson-alpha-7_A',
        'lesson-alpha-7_B',
        'lesson-alpha-7_C',
        'lesson-alpha-7_D',
      ]);

      mockWriteWithResponse.mockClear();

      // Press Next on E -> marks E as learnt and opens IntegratedTestScreen inside Learn!
      await ReactTestRenderer.act(async () => {
        findPressableByText(renderer!.root, 'Next →').props.onPress();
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
      for (let q = 0; q < 5; q += 1) {
        // Read which options exist and find target from current question prompt/options
        // First simulate an incorrect selection on Q0 to verify "Try Again" flow
        if (q === 0) {
          const allOptions = renderer!.root.findAll(
            (n) =>
              typeof n.props?.onPress === 'function' &&
              n.findAll(
                (c) =>
                  typeof c.props?.children === 'string' &&
                  /^[A-Z]$/.test(c.props.children),
              ).length > 0,
          );
          expect(allOptions.length).toBeGreaterThanOrEqual(2);

          // Test spoken answer via STT callback for the first option
          const spokenLetter = allOptions[0].findAll(
            (c) =>
              typeof c.props?.children === 'string' &&
              /^[A-Z]$/.test(c.props.children),
          )[0].props.children;

          await ReactTestRenderer.act(async () => {
            mockSttCallbacks?.onResult(`option ${spokenLetter}`);
            await flushPromises();
          });

          await ReactTestRenderer.act(async () => {
            findPressableByText(renderer!.root, 'Check Answer ✓').props.onPress();
            await flushPromises();
          });

          const afterCheckText = collectAllText(renderer!.root);
          if (afterCheckText.includes('Try again!')) {
            // Try Again clears and allows picking the next option
            await ReactTestRenderer.act(async () => {
              findPressableByText(renderer!.root, 'Try Again').props.onPress();
              await flushPromises();
            });
            // Skip forward after verifying Try Again works or check another option
            for (let optIdx = 1; optIdx < allOptions.length; optIdx += 1) {
              const candidate = allOptions[optIdx].findAll(
                (c) =>
                  typeof c.props?.children === 'string' &&
                  /^[A-Z]$/.test(c.props.children),
              )[0].props.children;
              await ReactTestRenderer.act(async () => {
                mockSttCallbacks?.onResult(candidate);
                await flushPromises();
              });
              await ReactTestRenderer.act(async () => {
                findPressableByText(renderer!.root, 'Check Answer ✓').props.onPress();
                await flushPromises();
              });
              if (collectAllText(renderer!.root).includes('✓ Correct!')) {
                break;
              }
            }
          }
        } else {
          // For remaining questions, answer via option check until correct
          const allOptions = renderer!.root.findAll(
            (n) =>
              typeof n.props?.onPress === 'function' &&
              n.findAll(
                (c) =>
                  typeof c.props?.children === 'string' &&
                  /^[A-Z]$/.test(c.props.children),
              ).length > 0,
          );
          for (const optNode of allOptions) {
            await ReactTestRenderer.act(async () => {
              optNode.props.onPress();
              await flushPromises();
            });
            await ReactTestRenderer.act(async () => {
              findPressableByText(renderer!.root, 'Check Answer ✓').props.onPress();
              await flushPromises();
            });
            if (collectAllText(renderer!.root).includes('✓ Correct!')) {
              break;
            }
            await ReactTestRenderer.act(async () => {
              findPressableByText(renderer!.root, 'Try Again').props.onPress();
              await flushPromises();
            });
          }
        }

        // Advance to next question or checkpoint summary
        const nextBtn =
          findPressableByText(renderer!.root, 'Next Question →') ||
          findPressableByText(renderer!.root, 'See Checkpoint Result →');
        await ReactTestRenderer.act(async () => {
          nextBtn.props.onPress();
          await flushPromises();
        });
      }

      // Checkpoint Summary should offer continuing to Letter F
      expect(collectAllText(renderer!.root)).toContain('Checkpoint Complete!');
      const continueToFBtn = findPressableByText(
        renderer!.root,
        'Continue to Letter F →',
      );
      expect(continueToFBtn).toBeDefined();

      mockWriteWithResponse.mockClear();

      await ReactTestRenderer.act(async () => {
        continueToFBtn.props.onPress();
        await flushPromises();
      });

      // Returned directly to Alphabets module at F (Item 6 of 7), F not learnt yet!
      const afterFText = collectAllText(renderer!.root);
      expect(afterFText).toContain('Item 6 of 7');
      expect(completedItemsState).not.toContain('lesson-alpha-7_F');
      // BLE transmitted 'F' (0x0B -> Cw==) once
      expect(mockWriteWithResponse).toHaveBeenCalledTimes(1);
      expect(mockWriteWithResponse).toHaveBeenLastCalledWith(
        BLE_SERVICE_UUID,
        BLE_CHARACTERISTIC_UUID,
        'Cw==',
      );

      // Exit module to grid and re-enter -> progress & position F (Item 6 of 7) are preserved!
      await ReactTestRenderer.act(async () => {
        findPressableByText(renderer!.root, '← Modules').props.onPress();
        await flushPromises();
      });
      expect(collectAllText(renderer!.root)).toContain('5/7');

      await ReactTestRenderer.act(async () => {
        findPressableByText(renderer!.root, 'Alphabets').props.onPress();
        await flushPromises();
      });
      expect(collectAllText(renderer!.root)).toContain('Item 6 of 7');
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
