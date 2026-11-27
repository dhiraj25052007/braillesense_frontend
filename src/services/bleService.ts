/**
 * BrailleSense BLE Service
 *
 * Manages scanning, connecting, writing Grade 1 English Braille bytes, and
 * subscribing to hardware button notifications ("NEXT", "BACK", "REPEAT") for
 * the ESP32_Braille hardware device via react-native-ble-plx.
 */

import { PermissionsAndroid, Platform } from 'react-native';
import type {
  BleError,
  BleManager as BleManagerType,
  Characteristic,
  Device,
  State as BleAdapterState,
  Subscription,
} from 'react-native-ble-plx';
import {
  BLE_CHARACTERISTIC_UUID,
  BLE_DEVICE_NAME,
  BLE_SCAN_TIMEOUT_MS,
  BLE_SERVICE_UUID,
  type HardwareCommand,
} from '../constants/ble';
import {
  encodeAlphabetToBase64,
  encodeByteToBase64,
  parseHardwareCommand,
} from './brailleEncoder';

export type BleConnectionStatus =
  | 'disconnected'
  | 'scanning'
  | 'connecting'
  | 'connected'
  | 'error';

export type BleStateSnapshot = {
  status: BleConnectionStatus;
  deviceName: string | null;
  deviceId: string | null;
  errorMessage: string;
  lastCommand: HardwareCommand | null;
  lastSentLetter: string | null;
};

export type SendLetterResult =
  | {
      sent: true;
      letter: string;
      byte: number;
      base64: string;
    }
  | {
      sent: false;
      reason: 'non-alphabet' | 'not-connected' | 'write-failed';
      error?: string;
    };

export type SendPatternResult =
    | {
        sent: true;
        byte: number;
        base64: string;
      }
    | {
        sent: false;
        reason: 'invalid-pattern' | 'not-connected' | 'write-failed';
        error?: string;
      };

type SendByteResult =
    | { sent: true; byte: number; base64: string }
    | { sent: false; reason: 'not-connected' | 'write-failed'; error?: string };

type StateListener = (snapshot: BleStateSnapshot) => void;
type CommandListener = (command: HardwareCommand) => void;

function matchesEsp32Device(device: Device | null | undefined): boolean {
  if (!device) {
    return false;
  }
  const name = (device.name ?? '').trim();
  const localName = (device.localName ?? '').trim();
  if (name === BLE_DEVICE_NAME || localName === BLE_DEVICE_NAME) {
    return true;
  }
  const targetService = BLE_SERVICE_UUID.toLowerCase();
  return Boolean(
    device.serviceUUIDs?.some((uuid) => uuid.toLowerCase() === targetService),
  );
}

function getAndroidApiLevel(): number {
  if (typeof Platform.Version === 'number') {
    return Platform.Version;
  }
  const parsed = parseInt(String(Platform.Version), 10);
  return Number.isNaN(parsed) ? 0 : parsed;
}

class BleServiceImpl {
  private manager: BleManagerType | null = null;
  private managerInitAttempted = false;

  private connectedDevice: Device | null = null;
  private writeWithResponse = true;
  private writeWithoutResponse = false;

  private monitorSub: Subscription | null = null;
  private disconnectSub: Subscription | null = null;
  private adapterStateSub: Subscription | null = null;
  private scanTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private activeScanCancel: (() => void) | null = null;

  private intentionalDisconnect = false;
  private disconnecting = false;
  private connectionAttemptId = 0;
  private connectionAttemptCancel: (() => void) | null = null;
  private pendingDevice: Device | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

  private stateListeners = new Set<StateListener>();
  private commandListeners = new Set<CommandListener>();

  private snapshot: BleStateSnapshot = {
    status: 'disconnected',
    deviceName: null,
    deviceId: null,
    errorMessage: '',
    lastCommand: null,
    lastSentLetter: null,
  };

  private getManager(): BleManagerType | null {
    if (this.manager) {
      return this.manager;
    }
    if (this.managerInitAttempted) {
      return null;
    }
    this.managerInitAttempted = true;

    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const blePlx = require('react-native-ble-plx');
      const BleManagerCtor = blePlx?.BleManager;
      if (typeof BleManagerCtor !== 'function') {
        return null;
      }
      const instance: BleManagerType = new BleManagerCtor();
      this.manager = instance;
      this.attachAdapterStateListener(instance);
      return instance;
    } catch {
      return null;
    }
  }

  private attachAdapterStateListener(manager: BleManagerType): void {
    this.adapterStateSub?.remove();
    this.adapterStateSub = manager.onStateChange((adapterState) => {
      if (adapterState === 'PoweredOff') {
        const wasActive =
          this.snapshot.status === 'connected' ||
          this.snapshot.status === 'scanning' ||
          this.snapshot.status === 'connecting';

        if (this.snapshot.status === 'scanning') {
          this.cancelActiveScan();
        }

        if (wasActive) {
          this.connectionAttemptId += 1;
          this.connectionAttemptCancel?.();
          this.cleanupConnectionRefs();
          this.updateSnapshot({
            status: 'error',
            deviceName: null,
            deviceId: null,
            errorMessage:
              'Bluetooth was turned off. Please turn Bluetooth back on to reconnect.',
          });
        }
      }
    }, false);
  }

  private updateSnapshot(partial: Partial<BleStateSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...partial };
    this.stateListeners.forEach((listener) => {
      listener(this.snapshot);
    });
  }

  private emitCommand(command: HardwareCommand): void {
    this.updateSnapshot({ lastCommand: command });
    this.commandListeners.forEach((listener) => {
      listener(command);
    });
  }

  private clearScanTimeout(): void {
    if (this.scanTimeoutId !== null) {
      clearTimeout(this.scanTimeoutId);
      this.scanTimeoutId = null;
    }
  }

  private cancelActiveScan(): void {
    if (this.activeScanCancel) {
      this.activeScanCancel();
    } else {
      this.clearScanTimeout();
    }
  }

  private cleanupConnectionRefs(): void {
    this.cancelActiveScan();
    this.clearScanTimeout();
    try {
      this.monitorSub?.remove();
    } catch {
      // ignore
    }
    this.monitorSub = null;

    try {
      this.disconnectSub?.remove();
    } catch {
      // ignore
    }
    this.disconnectSub = null;

    this.connectedDevice = null;
    this.pendingDevice = null;
    this.writeWithResponse = true;
    this.writeWithoutResponse = false;
  }

  public getSnapshot(): BleStateSnapshot {
    return this.snapshot;
  }

  public subscribeState(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  public subscribeCommands(listener: CommandListener): () => void {
    this.commandListeners.add(listener);
    return () => {
      this.commandListeners.delete(listener);
    };
  }

  public clearError(): void {
    if (this.snapshot.status === 'error' || this.snapshot.errorMessage) {
      this.updateSnapshot({
        status: this.connectedDevice ? 'connected' : 'disconnected',
        errorMessage: '',
      });
    }
  }

  public async requestPermissions(): Promise<{
    granted: boolean;
    errorMessage?: string;
  }> {
    if (Platform.OS !== 'android') {
      return { granted: true };
    }

    const apiLevel = getAndroidApiLevel();
    try {
      if (apiLevel >= 31) {
        const scanPerm = PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN;
        const connectPerm = PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT;
        const results = await PermissionsAndroid.requestMultiple([
          scanPerm,
          connectPerm,
        ]);

        const scanGranted =
          results[scanPerm] === PermissionsAndroid.RESULTS.GRANTED;
        const connectGranted =
          results[connectPerm] === PermissionsAndroid.RESULTS.GRANTED;

        if (!scanGranted || !connectGranted) {
          return {
            granted: false,
            errorMessage:
              'Bluetooth permissions were denied. Please allow Nearby Devices / Bluetooth access in phone settings.',
          };
        }
        return { granted: true };
      }

      const locationPerm = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
      const result = await PermissionsAndroid.request(locationPerm, {
        title: 'Location Permission for Bluetooth',
        message:
          'BrailleSense needs Location permission on this Android version to scan for ESP32_Braille.',
        buttonPositive: 'Allow',
        buttonNegative: 'Deny',
      });

      if (result !== PermissionsAndroid.RESULTS.GRANTED) {
        return {
          granted: false,
          errorMessage:
            'Location permission was denied. Android requires Location permission to scan for Bluetooth devices.',
        };
      }
      return { granted: true };
    } catch {
      return {
        granted: false,
        errorMessage: 'Could not request Bluetooth permissions on this device.',
      };
    }
  }

  private async ensureBluetoothReady(
    manager: BleManagerType,
  ): Promise<{ ready: boolean; errorMessage?: string }> {
    let state: BleAdapterState = await manager.state();

    if (state === 'Unknown' || state === 'Resetting') {
      state = await new Promise<BleAdapterState>((resolve) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            sub.remove();
            resolve(state);
          }
        }, 2000);

        const sub = manager.onStateChange((nextState) => {
          if (
            !settled &&
            nextState !== 'Unknown' &&
            nextState !== 'Resetting'
          ) {
            settled = true;
            clearTimeout(timer);
            sub.remove();
            resolve(nextState);
          }
        }, true);
      });
    }

    if (state === 'PoweredOn') {
      return { ready: true };
    }
    if (state === 'PoweredOff') {
      return {
        ready: false,
        errorMessage:
          'Bluetooth is turned off. Please turn on Bluetooth and try again.',
      };
    }
    if (state === 'Unauthorized') {
      return {
        ready: false,
        errorMessage:
          'Bluetooth permission is denied. Please allow Bluetooth access in your phone settings.',
      };
    }
    if (state === 'Unsupported') {
      return {
        ready: false,
        errorMessage: 'Bluetooth Low Energy is not supported on this device.',
      };
    }
    return {
      ready: false,
      errorMessage:
        'Bluetooth is currently unavailable. Please check Bluetooth settings and try again.',
    };
  }

  private async scanForEsp32(
    manager: BleManagerType,
  ): Promise<Device | null> {
    try {
      await manager.stopDeviceScan();
    } catch {
      // ignore if no scan active
    }

    return new Promise<Device | null>((resolve, reject) => {
      let settled = false;
      let cancelScan: () => void;

      const finish = (err: Error | null, device?: Device) => {
        if (settled) {
          return;
        }
        settled = true;
        if (this.activeScanCancel === cancelScan) {
          this.activeScanCancel = null;
        }
        this.clearScanTimeout();
        try {
          manager.stopDeviceScan();
        } catch {
          // ignore
        }
        if (err) {
          reject(err);
        } else {
          resolve(device ?? null);
        }
      };

      cancelScan = () => finish(null);
      this.activeScanCancel = cancelScan;

      this.scanTimeoutId = setTimeout(() => {
        finish(
          new Error(
            `${BLE_DEVICE_NAME} was not found. Make sure your Braille hardware is powered on and nearby.`,
          ),
        );
      }, BLE_SCAN_TIMEOUT_MS);

      // Scan without service UUID filter so devices that omit the 128-bit UUID
      // from the primary advertising packet (advertising only ESP32_Braille) are still found.
      try {
        manager.startDeviceScan(
          null,
          { allowDuplicates: false, scanMode: 2 },
          (scanError, scannedDevice) => {
            if (scanError) {
              finish(
                new Error(
                  scanError.message ||
                    'Bluetooth scan failed. Please ensure Bluetooth and Location services are enabled.',
                ),
              );
              return;
            }
            if (matchesEsp32Device(scannedDevice) && scannedDevice) {
              finish(null, scannedDevice);
            }
          },
        );
      } catch (error) {
        finish(
          error instanceof Error
            ? error
            : new Error('Bluetooth scan failed.'),
        );
      }
    });
  }

  private async configureCharacteristic(device: Device): Promise<void> {
    const characteristics = await device.characteristicsForService(
      BLE_SERVICE_UUID,
    );
    const targetCharUuid = BLE_CHARACTERISTIC_UUID.toLowerCase();
    const targetChar = characteristics.find(
      (c) => c.uuid.toLowerCase() === targetCharUuid,
    );

    if (!targetChar) {
      throw new Error(
        `Connected to ${BLE_DEVICE_NAME}, but Braille characteristic ${BLE_CHARACTERISTIC_UUID} was not found.`,
      );
    }

    this.writeWithResponse = targetChar.isWritableWithResponse;
    this.writeWithoutResponse = targetChar.isWritableWithoutResponse;

    if (!targetChar.isWritableWithResponse && !targetChar.isWritableWithoutResponse) {
      throw new Error(
        `Braille characteristic on ${BLE_DEVICE_NAME} does not support writing.`,
      );
    }

    if (targetChar.isNotifiable || targetChar.isIndicatable) {
      this.monitorSub?.remove();
      this.monitorSub = device.monitorCharacteristicForService(
        BLE_SERVICE_UUID,
        BLE_CHARACTERISTIC_UUID,
        (monitorError: BleError | null, characteristic: Characteristic | null) => {
          if (monitorError) {
            if (this.intentionalDisconnect) {
              return;
            }
            // Disconnection errors are handled by onDisconnected; surface only unexpected monitor failures.
            return;
          }
          const cmd = parseHardwareCommand(characteristic?.value);
          if (cmd) {
            this.emitCommand(cmd);
          }
        },
      );
    }
  }

  public async connect(): Promise<boolean> {
    if (
      this.disconnecting ||
      this.snapshot.status === 'scanning' ||
      this.snapshot.status === 'connecting'
    ) {
      return false;
    }
    if (this.snapshot.status === 'connected' && this.connectedDevice) {
      return true;
    }

    const manager = this.getManager();
    if (!manager) {
      this.updateSnapshot({
        status: 'error',
        errorMessage:
          'Bluetooth Low Energy module is unavailable in this runtime.',
      });
      return false;
    }

    const attemptId = ++this.connectionAttemptId;
    this.intentionalDisconnect = false;

    let cancelAttempt!: () => void;
    const cancelled = new Promise<boolean>((resolve) => {
      cancelAttempt = () => resolve(false);
    });
    this.connectionAttemptCancel = cancelAttempt;

    try {
      return await Promise.race([
        this.runConnectionAttempt(manager, attemptId),
        cancelled,
      ]);
    } finally {
      if (this.connectionAttemptCancel === cancelAttempt) {
        this.connectionAttemptCancel = null;
      }
    }
  }

  private async runConnectionAttempt(
    manager: BleManagerType,
    attemptId: number,
  ): Promise<boolean> {
    const isCurrentAttempt = () => this.connectionAttemptId === attemptId;
    const perm = await this.requestPermissions();
    if (!isCurrentAttempt()) {
      return false;
    }
    if (!perm.granted) {
      this.updateSnapshot({
        status: 'error',
        errorMessage:
          perm.errorMessage ?? 'Bluetooth permissions were denied.',
      });
      return false;
    }

    const bt = await this.ensureBluetoothReady(manager);
    if (!isCurrentAttempt()) {
      return false;
    }
    if (!bt.ready) {
      this.updateSnapshot({
        status: 'error',
        errorMessage: bt.errorMessage ?? 'Bluetooth is not ready.',
      });
      return false;
    }

    try {
      this.updateSnapshot({
        status: 'scanning',
        errorMessage: '',
        deviceName: null,
        deviceId: null,
      });

      const scanned = await this.scanForEsp32(manager);
      if (!isCurrentAttempt()) {
        return false;
      }
      if (!scanned) {
        this.updateSnapshot({
          status: 'disconnected',
          deviceName: null,
          deviceId: null,
          errorMessage: '',
        });
        return false;
      }

      this.pendingDevice = scanned;

      this.updateSnapshot({
        status: 'connecting',
        deviceName: scanned.name || scanned.localName || BLE_DEVICE_NAME,
        deviceId: scanned.id,
        errorMessage: '',
      });

      const connected = await scanned.connect({ autoConnect: false });
      if (!isCurrentAttempt()) {
        return false;
      }
      this.pendingDevice = connected;
      await connected.discoverAllServicesAndCharacteristics();
      if (!isCurrentAttempt()) {
        return false;
      }

      this.connectedDevice = connected;

      this.disconnectSub?.remove();
      this.disconnectSub = connected.onDisconnected(() => {
        if (!isCurrentAttempt()) {
          return;
        }
        const wasIntentional = this.intentionalDisconnect;
        this.intentionalDisconnect = false;
        this.cleanupConnectionRefs();
        this.updateSnapshot({
          status: 'disconnected',
          deviceName: null,
          deviceId: null,
          errorMessage: wasIntentional
            ? ''
            : `${BLE_DEVICE_NAME} disconnected. Tap Connect to pair again.`,
        });
      });

      await this.configureCharacteristic(connected);
      if (!isCurrentAttempt()) {
        return false;
      }

      this.pendingDevice = null;
      this.updateSnapshot({
        status: 'connected',
        deviceName: connected.name || connected.localName || BLE_DEVICE_NAME,
        deviceId: connected.id,
        errorMessage: '',
      });

      return true;
    } catch (err) {
      if (!isCurrentAttempt()) {
        return false;
      }

      const deviceId = this.pendingDevice?.id ?? this.connectedDevice?.id;
      this.cleanupConnectionRefs();
      if (deviceId) {
        try {
          await manager.cancelDeviceConnection(deviceId);
        } catch {
          // ignore
        }
      }
      if (!isCurrentAttempt()) {
        return false;
      }
      this.updateSnapshot({
        status: 'error',
        deviceName: null,
        deviceId: null,
        errorMessage:
          err instanceof Error
            ? err.message
            : `Failed to connect to ${BLE_DEVICE_NAME}.`,
      });
      return false;
    }
  }

  public async disconnect(): Promise<void> {
    if (this.disconnecting) {
      return;
    }

    this.disconnecting = true;
    const manager = this.getManager();
    const devices = [this.pendingDevice, this.connectedDevice].filter(
      (device, index, all): device is Device =>
        Boolean(device) &&
        all.findIndex((candidate) => candidate?.id === device?.id) === index,
    );
    this.connectionAttemptId += 1;
    this.connectionAttemptCancel?.();
    this.intentionalDisconnect = true;

    try {
      this.cleanupConnectionRefs();

      if (manager) {
        for (const device of devices) {
          try {
            await manager.cancelDeviceConnection(device.id);
          } catch {
            // ignore disconnect errors
          }
        }
      }

      this.intentionalDisconnect = false;
      this.updateSnapshot({
        status: 'disconnected',
        deviceName: null,
        deviceId: null,
        errorMessage: '',
      });
    } finally {
      this.disconnecting = false;
    }
  }

  /**
   * Encodes a single Grade 1 English alphabet character (A-Z) into one raw byte
   * (Base64-encoded for react-native-ble-plx) and queues the GATT write so rapid
   * navigation never triggers overlapping writes.
   */
  public sendBrailleLetter(character: string): Promise<SendLetterResult> {
    const encoded = encodeAlphabetToBase64(character);
    if (!encoded) {
      return Promise.resolve({ sent: false, reason: 'non-alphabet' });
    }

    return this.sendBrailleByte(encoded.byte, encoded.base64, encoded.letter).then(
      (result) =>
        result.sent
          ? { ...result, letter: encoded.letter }
          : result,
    );
  }

  public sendBraillePattern(dots: readonly number[]): Promise<SendPatternResult> {
    if (
      !Array.isArray(dots) ||
      new Set(dots).size !== dots.length ||
      dots.some((dot) => !Number.isInteger(dot) || dot < 1 || dot > 6)
    ) {
      return Promise.resolve({ sent: false, reason: 'invalid-pattern' });
    }

    const byte = dots.reduce((value, dot) => value + 2 ** (dot - 1), 0);
    return this.sendBrailleByte(byte, encodeByteToBase64(byte));
  }

  private sendBrailleByte(
    byte: number,
    base64: string,
    letter?: string,
  ): Promise<SendByteResult> {
    if (this.snapshot.status !== 'connected' || !this.connectedDevice) {
      return Promise.resolve({ sent: false, reason: 'not-connected' });
    }

    const executeWrite = async (): Promise<SendByteResult> => {
      const device = this.connectedDevice;
      if (this.snapshot.status !== 'connected' || !device) {
        return { sent: false, reason: 'not-connected' };
      }

      try {
        if (this.writeWithResponse) {
          await device.writeCharacteristicWithResponseForService(
            BLE_SERVICE_UUID,
            BLE_CHARACTERISTIC_UUID,
            base64,
          );
        } else if (this.writeWithoutResponse) {
          await device.writeCharacteristicWithoutResponseForService(
            BLE_SERVICE_UUID,
            BLE_CHARACTERISTIC_UUID,
            base64,
          );
        } else {
          return {
            sent: false,
            reason: 'write-failed',
            error: 'Characteristic is not writable.',
          };
        }

        if (letter) {
          this.updateSnapshot({ lastSentLetter: letter });
        }
        return {
          sent: true,
          byte,
          base64,
        };
      } catch (err) {
        return {
          sent: false,
          reason: 'write-failed',
          error:
            err instanceof Error
              ? err.message
              : 'Failed to send Braille pattern to ESP32_Braille.',
        };
      }
    };

    const queued = this.writeQueue.then(executeWrite, executeWrite);
    // Keep the queue alive even if one write fails.
    this.writeQueue = queued.then(
      () => undefined,
      () => undefined,
    );
    return queued;
  }
}

export const bleService = new BleServiceImpl();
