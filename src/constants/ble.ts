/**
 * BLE hardware configuration and protocol constants for the BrailleSense ESP32 device.
 */

export const BLE_DEVICE_NAME = 'ESP32_Braille';
export const BLE_SERVICE_UUID = '12345678-1234-1234-1234-123456789000';
export const BLE_CHARACTERISTIC_UUID = '12345678-1234-1234-1234-123456789001';

export const BLE_SCAN_TIMEOUT_MS = 12_000;

export const HARDWARE_COMMANDS = {
  NEXT: 'NEXT',
  BACK: 'BACK',
  REPEAT: 'REPEAT',
} as const;

export type HardwareCommand =
  (typeof HARDWARE_COMMANDS)[keyof typeof HARDWARE_COMMANDS];
