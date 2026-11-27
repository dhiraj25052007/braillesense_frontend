/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { PermissionsAndroid, Platform } from 'react-native';

import {
  BLE_CHARACTERISTIC_UUID,
  BLE_DEVICE_NAME,
  BLE_SERVICE_UUID,
} from '../src/constants/ble';
import {
  GRADE1_ALPHABET_BRAILLE_BYTES,
  decodeBase64ToBytes,
  decodeBase64ToText,
  encodeAlphabetToBase64,
  encodeAlphabetToByte,
  encodeByteToBase64,
  parseHardwareCommand,
} from '../src/services/brailleEncoder';

// ─── Mock react-native-ble-plx for service & LearnScreen integration tests ────

type ScanCallback = (error: any, device: any) => void;
type MonitorCallback = (error: any, characteristic: any) => void;
type DisconnectCallback = (error: any, device: any) => void;
type StateChangeCallback = (state: string) => void;

const mockWriteWithResponse = jest.fn();
const mockWriteWithoutResponse = jest.fn();
const mockDiscoverAll = jest.fn();
const mockCharacteristicsForService = jest.fn();
const mockCancelDeviceConnection = jest.fn();
const mockStopDeviceScan = jest.fn();
const mockState = jest.fn();

let mockActiveScanCb: ScanCallback | null = null;
let mockActiveMonitorCb: MonitorCallback | null = null;
let mockActiveDisconnectCb: DisconnectCallback | null = null;
let mockActiveStateCb: StateChangeCallback | null = null;
let mockBleManagerShouldThrow = false;
let mockScanShouldFindDevice = true;

const NodeBuffer = (
  globalThis as unknown as {
    Buffer: {
      from: (
        data: string | number[],
        encoding?: string,
      ) => { toString: (enc: string) => string };
    };
  }
).Buffer;

const mockDevice: any = {
  id: 'AA:BB:CC:DD:EE:FF',
  name: BLE_DEVICE_NAME,
  localName: BLE_DEVICE_NAME,
  serviceUUIDs: [BLE_SERVICE_UUID],
  connect: jest.fn(async (): Promise<any> => mockDevice),
  discoverAllServicesAndCharacteristics: mockDiscoverAll,
  characteristicsForService: mockCharacteristicsForService,
  monitorCharacteristicForService: jest.fn(
    (_svc: string, _char: string, cb: MonitorCallback) => {
      mockActiveMonitorCb = cb;
      return {
        remove: jest.fn(() => {
          if (mockActiveMonitorCb === cb) {
            mockActiveMonitorCb = null;
          }
        }),
      };
    },
  ),
  onDisconnected: jest.fn((cb: DisconnectCallback) => {
    mockActiveDisconnectCb = cb;
    return {
      remove: jest.fn(() => {
        if (mockActiveDisconnectCb === cb) {
          mockActiveDisconnectCb = null;
        }
      }),
    };
  }),
  writeCharacteristicWithResponseForService: mockWriteWithResponse,
  writeCharacteristicWithoutResponseForService: mockWriteWithoutResponse,
};

jest.mock('react-native-ble-plx', () => {
  return {
    BleManager: jest.fn().mockImplementation(() => {
      if (mockBleManagerShouldThrow) {
        throw new Error('BLE native unavailable');
      }
      return {
        state: mockState,
        onStateChange: jest.fn((cb: StateChangeCallback, emitCurrent: boolean) => {
          mockActiveStateCb = cb;
          if (emitCurrent) {
            cb('PoweredOn');
          }
          return {
            remove: jest.fn(() => {
              if (mockActiveStateCb === cb) {
                mockActiveStateCb = null;
              }
            }),
          };
        }),
        startDeviceScan: jest.fn(
          (_uuids: any, _opts: any, cb: ScanCallback) => {
            mockActiveScanCb = cb;
            if (mockScanShouldFindDevice) {
              cb(null, mockDevice);
            }
          },
        ),
        stopDeviceScan: mockStopDeviceScan,
        cancelDeviceConnection: mockCancelDeviceConnection,
      };
    }),
  };
});

const mockSpeakLessonItem = jest.fn().mockResolvedValue(undefined);
const mockStopSpeaking = jest.fn().mockResolvedValue(undefined);

jest.mock('../src/services/voiceService', () => ({
  getSavedVoiceLanguage: jest.fn().mockResolvedValue('English'),
  saveVoiceLanguage: jest.fn().mockResolvedValue(undefined),
  speakLessonItem: (...args: any[]) => mockSpeakLessonItem(...args),
  stopSpeaking: (...args: any[]) => mockStopSpeaking(...args),
  isSttAvailable: jest.fn().mockReturnValue(false),
  initialiseSttListeners: jest.fn(),
  destroySttListeners: jest.fn().mockResolvedValue(undefined),
  startListening: jest.fn().mockResolvedValue({ success: false }),
  stopListening: jest.fn().mockResolvedValue(undefined),
}));

import { BleProvider } from '../src/context/BleContext';
import { bleService } from '../src/services/bleService';
import { LearnScreen } from '../src/screens/user/LearnScreen';
import type { Lesson } from '../src/types';

jest.setTimeout(20000);

const flushPromises = () =>
  new Promise<void>((resolve) => setTimeout(resolve, 0));

const ALPHABET_LESSON: Lesson = {
  _id: 'lesson-alpha',
  title: 'Grade 1 Alphabet A-C',
  description: 'First three letters',
  language: 'English',
  category: 'Letters',
  difficulty: 'Beginner',
  isPublished: true,
  content: [
    { character: 'A', braillePattern: [1], explanation: 'Dot 1' },
    { character: 'B', braillePattern: [1, 2], explanation: 'Dots 1 and 2' },
    { character: 'C', braillePattern: [1, 4], explanation: 'Dots 1 and 4' },
    { character: '1', braillePattern: [1], explanation: 'Number one' },
    { character: 'D', braillePattern: [1, 4, 5], explanation: 'Letter D' },
  ],
};

const NUMBERS_LESSON: Lesson = {
  _id: 'lesson-numbers',
  title: 'Numbers 1-2',
  description: 'Non-alphabet lesson items',
  language: 'English',
  category: 'Numbers',
  difficulty: 'Beginner',
  isPublished: true,
  content: [
    { character: '1', braillePattern: [1], explanation: 'Number one' },
    { character: '2', braillePattern: [1, 2], explanation: 'Number two' },
  ],
};

describe('Grade 1 Braille Encoder & BLE Protocol', () => {
  test('maps all 26 Grade 1 English alphabets A-Z to exact agreed hex bytes', () => {
    const expected: Record<string, number> = {
      A: 0x01,
      B: 0x03,
      C: 0x09,
      D: 0x19,
      E: 0x11,
      F: 0x0b,
      G: 0x1b,
      H: 0x13,
      I: 0x0a,
      J: 0x1a,
      K: 0x05,
      L: 0x07,
      M: 0x0d,
      N: 0x1d,
      O: 0x15,
      P: 0x0f,
      Q: 0x1f,
      R: 0x17,
      S: 0x0e,
      T: 0x1e,
      U: 0x25,
      V: 0x27,
      W: 0x3a,
      X: 0x2d,
      Y: 0x3d,
      Z: 0x35,
    };

    expect(Object.keys(GRADE1_ALPHABET_BRAILLE_BYTES)).toHaveLength(26);

    for (const [letter, hex] of Object.entries(expected)) {
      expect(encodeAlphabetToByte(letter)).toBe(hex);
      expect(encodeAlphabetToByte(letter.toLowerCase())).toBe(hex);

      const encoded = encodeAlphabetToBase64(letter);
      expect(encoded).not.toBeNull();
      expect(encoded?.byte).toBe(hex);
      // Verify exact raw-byte Base64 matches Node's Buffer encoding
      const expectedB64 = NodeBuffer.from([hex]).toString('base64');
      expect(encoded?.base64).toBe(expectedB64);
      expect(decodeBase64ToBytes(encoded!.base64)).toEqual([hex]);
    }
  });

  test('verifies A, B, and C Base64 test values (AQ==, Aw==, CQ==)', () => {
    expect(encodeByteToBase64(0x01)).toBe('AQ==');
    expect(encodeByteToBase64(0x03)).toBe('Aw==');
    expect(encodeByteToBase64(0x09)).toBe('CQ==');

    expect(encodeAlphabetToBase64('A')).toEqual({
      letter: 'A',
      byte: 0x01,
      base64: 'AQ==',
    });
    expect(encodeAlphabetToBase64('B')).toEqual({
      letter: 'B',
      byte: 0x03,
      base64: 'Aw==',
    });
    expect(encodeAlphabetToBase64('c')).toEqual({
      letter: 'C',
      byte: 0x09,
      base64: 'CQ==',
    });
  });

  test('rejects and ignores non-A-Z lesson items (numbers, words, headings, symbols)', () => {
    const invalidInputs = [
      '',
      ' ',
      '0',
      '1',
      '9',
      '10',
      'AB',
      'CAT',
      'Heading 1',
      'अ',
      '!',
      '⠿',
    ];
    for (const item of invalidInputs) {
      expect(encodeAlphabetToByte(item)).toBeNull();
      expect(encodeAlphabetToBase64(item)).toBeNull();
    }
  });

  test('parses ESP32 BLE notification payloads for NEXT, BACK, and REPEAT', () => {
    const nextB64 = NodeBuffer.from('NEXT', 'utf8').toString('base64');
    const backB64 = NodeBuffer.from('BACK\0', 'utf8').toString('base64');
    const repeatB64 = NodeBuffer.from('REPEAT\r\n', 'utf8').toString('base64');
    const unknownB64 = NodeBuffer.from('PING', 'utf8').toString('base64');

    expect(decodeBase64ToText(nextB64)).toBe('NEXT');
    expect(parseHardwareCommand(nextB64)).toBe('NEXT');
    expect(parseHardwareCommand(backB64)).toBe('BACK');
    expect(parseHardwareCommand(repeatB64)).toBe('REPEAT');
    expect(parseHardwareCommand(unknownB64)).toBeNull();
    expect(parseHardwareCommand(null)).toBeNull();
    expect(parseHardwareCommand('')).toBeNull();
  });
});

describe('BleService & LearnScreen Hardware Synchronization', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockBleManagerShouldThrow = false;
    mockScanShouldFindDevice = true;
    mockActiveScanCb = null;
    mockActiveMonitorCb = null;
    mockActiveDisconnectCb = null;
    mockActiveStateCb = null;

    jest
      .spyOn(PermissionsAndroid, 'requestMultiple')
      .mockResolvedValue({
        [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN]:
          PermissionsAndroid.RESULTS.GRANTED,
        [PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]:
          PermissionsAndroid.RESULTS.GRANTED,
      } as any);
    jest
      .spyOn(PermissionsAndroid, 'request')
      .mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED);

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
    mockWriteWithoutResponse.mockResolvedValue({});
    mockCancelDeviceConnection.mockResolvedValue(mockDevice);
    mockStopDeviceScan.mockResolvedValue(undefined);

    await bleService.disconnect();
  });

  test('connects, sends A-Z bytes once per navigation, ignores non-A-Z, and handles NEXT/BACK/REPEAT', async () => {
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;

    const renderLearn = (
      moduleId: 'alphabets' | 'numbers' = 'alphabets',
    ) => (
      <BleProvider>
        <LearnScreen
          key={moduleId}
          lessons={[ALPHABET_LESSON, NUMBERS_LESSON]}
          loading={false}
          errorMessage=""
          onRetry={jest.fn()}
          completedItems={[]}
          onToggleComplete={jest.fn()}
          initialModuleId={moduleId}
        />
      </BleProvider>
    );

    try {
      await ReactTestRenderer.act(async () => {
        renderer = ReactTestRenderer.create(renderLearn('alphabets'));
        await flushPromises();
      });

      // Trigger BLE connect via service (same path as Connect button)
      await ReactTestRenderer.act(async () => {
        const ok = await bleService.connect();
        expect(ok).toBe(true);
        await flushPromises();
      });

      expect(bleService.getSnapshot().status).toBe('connected');
      // Current character 'A' should be synced once on connect (AQ==)
      expect(mockWriteWithResponse).toHaveBeenCalledTimes(1);
      expect(mockWriteWithResponse).toHaveBeenLastCalledWith(
        BLE_SERVICE_UUID,
        BLE_CHARACTERISTIC_UUID,
        'AQ==',
      );

      // Hardware NEXT button -> moves from A to B and sends Aw== once
      await ReactTestRenderer.act(async () => {
        mockActiveMonitorCb?.(null, {
          value: NodeBuffer.from('NEXT', 'utf8').toString('base64'),
        });
        await flushPromises();
      });

      expect(
        renderer!.root.findAll(
          (n) =>
            Array.isArray(n.props.children) &&
            n.props.children.join('').includes('Item 2 of 5'),
        ).length,
      ).toBeGreaterThan(0);
      expect(mockWriteWithResponse).toHaveBeenCalledTimes(2);
      expect(mockWriteWithResponse).toHaveBeenLastCalledWith(
        BLE_SERVICE_UUID,
        BLE_CHARACTERISTIC_UUID,
        'Aw==',
      );

      // Hardware BACK button -> moves from B to A and sends AQ== once
      await ReactTestRenderer.act(async () => {
        mockActiveMonitorCb?.(null, {
          value: NodeBuffer.from('BACK', 'utf8').toString('base64'),
        });
        await flushPromises();
      });

      expect(
        renderer!.root.findAll(
          (n) =>
            Array.isArray(n.props.children) &&
            n.props.children.join('').includes('Item 1 of 5'),
        ).length,
      ).toBeGreaterThan(0);
      expect(mockWriteWithResponse).toHaveBeenCalledTimes(3);
      expect(mockWriteWithResponse).toHaveBeenLastCalledWith(
        BLE_SERVICE_UUID,
        BLE_CHARACTERISTIC_UUID,
        'AQ==',
      );

      // Turn Auto: OFF, then send hardware REPEAT -> must speak AND resend AQ==
      const autoOffBtn = renderer!.root.findAll(
        (node) =>
          typeof node.props?.onPress === 'function' &&
          node.findAll(
            (child) =>
              typeof child.props?.children === 'string' &&
              child.props.children.includes('Auto: ON'),
          ).length > 0,
      )[0];
      expect(autoOffBtn).toBeDefined();

      await ReactTestRenderer.act(async () => {
        autoOffBtn.props.onPress();
        await flushPromises();
      });

      mockSpeakLessonItem.mockClear();
      const writesBeforeRepeat = mockWriteWithResponse.mock.calls.length;

      await ReactTestRenderer.act(async () => {
        mockActiveMonitorCb?.(null, {
          value: NodeBuffer.from('REPEAT', 'utf8').toString('base64'),
        });
        await flushPromises();
      });

      expect(mockSpeakLessonItem).toHaveBeenCalledWith('A', 'Dot 1', 'English');
      expect(mockWriteWithResponse).toHaveBeenCalledTimes(writesBeforeRepeat + 1);
      expect(mockWriteWithResponse).toHaveBeenLastCalledWith(
        BLE_SERVICE_UUID,
        BLE_CHARACTERISTIC_UUID,
        'AQ==',
      );

      // Navigate to index 2 ('C' = 'CQ=='), then index 3 ('1' = non-alphabet -> NO write)
      await ReactTestRenderer.act(async () => {
        mockActiveMonitorCb?.(null, {
          value: NodeBuffer.from('NEXT', 'utf8').toString('base64'),
        });
        await flushPromises();
      });
      await ReactTestRenderer.act(async () => {
        mockActiveMonitorCb?.(null, {
          value: NodeBuffer.from('NEXT', 'utf8').toString('base64'),
        });
        await flushPromises();
      });
      expect(mockWriteWithResponse).toHaveBeenLastCalledWith(
        BLE_SERVICE_UUID,
        BLE_CHARACTERISTIC_UUID,
        'CQ==',
      );

      const writesAtC = mockWriteWithResponse.mock.calls.length;
      await ReactTestRenderer.act(async () => {
        mockActiveMonitorCb?.(null, {
          value: NodeBuffer.from('NEXT', 'utf8').toString('base64'),
        });
        await flushPromises();
      });
      // Item '1' must NOT trigger a BLE write
      expect(mockWriteWithResponse).toHaveBeenCalledTimes(writesAtC);

      // Switch to Numbers module -> must NOT write over BLE
      await ReactTestRenderer.act(async () => {
        renderer!.update(renderLearn('numbers'));
        await flushPromises();
      });
      expect(mockWriteWithResponse).toHaveBeenCalledTimes(writesAtC);

      // Switch back to Alphabets and verify unexpected disconnect + reconnect re-syncs 'A'
      await ReactTestRenderer.act(async () => {
        renderer!.update(renderLearn('alphabets'));
        await flushPromises();
      });
      expect(mockWriteWithResponse).toHaveBeenLastCalledWith(
        BLE_SERVICE_UUID,
        BLE_CHARACTERISTIC_UUID,
        'AQ==',
      );

      // Unexpected disconnect updates status, and reconnect re-syncs 'A'
      await ReactTestRenderer.act(async () => {
        mockActiveDisconnectCb?.(null, mockDevice);
        await flushPromises();
      });
      expect(bleService.getSnapshot().status).toBe('disconnected');

      await ReactTestRenderer.act(async () => {
        const reconnected = await bleService.connect();
        expect(reconnected).toBe(true);
        await flushPromises();
      });
      expect(bleService.getSnapshot().status).toBe('connected');
      expect(mockWriteWithResponse).toHaveBeenLastCalledWith(
        BLE_SERVICE_UUID,
        BLE_CHARACTERISTIC_UUID,
        'AQ==',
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

  test('reports helpful errors when Bluetooth is powered off or permissions denied', async () => {
    const originalOs = Platform.OS;
    const originalVersion = Platform.Version;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    Object.defineProperty(Platform, 'Version', { value: 33, configurable: true });

    try {
      mockState.mockResolvedValueOnce('PoweredOff');
      const offOk = await bleService.connect();
      expect(offOk).toBe(false);
      expect(bleService.getSnapshot().status).toBe('error');
      expect(bleService.getSnapshot().errorMessage).toContain('Bluetooth is turned off');

      jest
        .spyOn(PermissionsAndroid, 'requestMultiple')
        .mockResolvedValueOnce({
          [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN]:
            PermissionsAndroid.RESULTS.DENIED,
          [PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]:
            PermissionsAndroid.RESULTS.DENIED,
        } as any);

      const permOk = await bleService.connect();
      expect(permOk).toBe(false);
      expect(bleService.getSnapshot().status).toBe('error');
      expect(bleService.getSnapshot().errorMessage).toContain('denied');
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOs, configurable: true });
      Object.defineProperty(Platform, 'Version', {
        value: originalVersion,
        configurable: true,
      });
    }
  });

  test('cancelling a scan stops it and settles the pending connect call', async () => {
    mockScanShouldFindDevice = false;
    const connectPromise = bleService.connect();

    await ReactTestRenderer.act(async () => {
      await flushPromises();
    });

    expect(mockActiveScanCb).not.toBeNull();

    await bleService.disconnect();

    await expect(connectPromise).resolves.toBe(false);
    expect(mockStopDeviceScan).toHaveBeenCalled();
    expect(bleService.getSnapshot().status).toBe('disconnected');
    expect(mockActiveScanCb).not.toBeNull();
    mockActiveScanCb?.(null, mockDevice);
    expect(bleService.getSnapshot().status).toBe('disconnected');
  });

  test('disconnect settles a pending device connection without stale listeners', async () => {
    let resolvePendingConnect: ((device: any) => void) | undefined;
    mockDevice.connect.mockImplementationOnce(
      () =>
        new Promise<any>((resolve) => {
          resolvePendingConnect = resolve;
        }),
    );

    const connectPromise = bleService.connect();
    await flushPromises();

    expect(bleService.getSnapshot().status).toBe('connecting');

    await bleService.disconnect();
    await expect(connectPromise).resolves.toBe(false);
    expect(mockCancelDeviceConnection).toHaveBeenCalledWith(mockDevice.id);
    expect(mockActiveDisconnectCb).toBeNull();

    const reconnectResult = await bleService.connect();
    expect(reconnectResult).toBe(true);
    expect(bleService.getSnapshot().status).toBe('connected');
    expect(mockDevice.onDisconnected).toHaveBeenCalledTimes(1);

    resolvePendingConnect?.(mockDevice);
    await flushPromises();
    expect(bleService.getSnapshot().status).toBe('connected');

    await bleService.disconnect();
    expect(mockActiveDisconnectCb).toBeNull();
  });

  test('serializes rapid queued writes without overlapping GATT calls', async () => {
    await bleService.connect();
    mockWriteWithResponse.mockClear();

    let inFlight = 0;
    let maxConcurrent = 0;
    mockWriteWithResponse.mockImplementation(
      () =>
        new Promise((resolve) => {
          inFlight += 1;
          maxConcurrent = Math.max(maxConcurrent, inFlight);
          setTimeout(() => {
            inFlight -= 1;
            resolve({});
          }, 15);
        }),
    );

    const results = await Promise.all([
      bleService.sendBrailleLetter('A'),
      bleService.sendBrailleLetter('B'),
      bleService.sendBrailleLetter('C'),
    ]);

    expect(maxConcurrent).toBe(1);
    expect(results.every((r) => r.sent)).toBe(true);
    expect(mockWriteWithResponse.mock.calls.map((c) => c[2])).toEqual([
      'AQ==',
      'Aw==',
      'CQ==',
    ]);
  });

  test('writes six-dot patterns through the existing queued Base64 characteristic path', async () => {
    await bleService.connect();
    mockWriteWithResponse.mockClear();

    const sent = await bleService.sendBraillePattern([3, 4, 5, 6]);
    const invalid = await bleService.sendBraillePattern([7]);

    expect(sent).toEqual({ sent: true, byte: 0x3c, base64: 'PA==' });
    expect(invalid).toEqual({ sent: false, reason: 'invalid-pattern' });
    expect(mockWriteWithResponse).toHaveBeenCalledTimes(1);
    expect(mockWriteWithResponse).toHaveBeenCalledWith(
      BLE_SERVICE_UUID,
      BLE_CHARACTERISTIC_UUID,
      'PA==',
    );
  });
});
