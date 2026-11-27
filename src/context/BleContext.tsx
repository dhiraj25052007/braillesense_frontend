/**
 * BleContext – Shared BLE connection state across user tabs.
 *
 * Mounted in HomeScreen so switching between Home, Learn, Practice, and Profile
 * never drops the ESP32_Braille connection when LearnScreen unmounts.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { HardwareCommand } from '../constants/ble';
import {
  bleService,
  type BleStateSnapshot,
  type SendLetterResult,
  type SendPatternResult,
} from '../services/bleService';

export type BleContextValue = BleStateSnapshot & {
  connect: () => Promise<boolean>;
  disconnect: () => Promise<void>;
  clearError: () => void;
  sendBrailleLetter: (character: string) => Promise<SendLetterResult>;
  sendBraillePattern: (dots: readonly number[]) => Promise<SendPatternResult>;
  subscribeCommands: (listener: (command: HardwareCommand) => void) => () => void;
};

const BleContext = createContext<BleContextValue | null>(null);

export function BleProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<BleStateSnapshot>(() =>
    bleService.getSnapshot(),
  );

  useEffect(() => {
    return bleService.subscribeState(setSnapshot);
  }, []);

  const connect = useCallback(() => bleService.connect(), []);
  const disconnect = useCallback(() => bleService.disconnect(), []);
  const clearError = useCallback(() => bleService.clearError(), []);
  const sendBrailleLetter = useCallback(
    (character: string) => bleService.sendBrailleLetter(character),
    [],
  );
  const sendBraillePattern = useCallback(
    (dots: readonly number[]) => bleService.sendBraillePattern(dots),
    [],
  );
  const subscribeCommands = useCallback(
    (listener: (command: HardwareCommand) => void) =>
      bleService.subscribeCommands(listener),
    [],
  );

  const value = useMemo<BleContextValue>(
    () => ({
      ...snapshot,
      connect,
      disconnect,
      clearError,
      sendBrailleLetter,
      sendBraillePattern,
      subscribeCommands,
    }),
    [snapshot, connect, disconnect, clearError, sendBrailleLetter, sendBraillePattern, subscribeCommands],
  );

  return <BleContext.Provider value={value}>{children}</BleContext.Provider>;
}

export function useBleContext(): BleContextValue {
  const ctx = useContext(BleContext);
  if (ctx) {
    return ctx;
  }
  // Safe fallback if a screen is rendered standalone in tests outside BleProvider.
  return {
    ...bleService.getSnapshot(),
    connect: () => bleService.connect(),
    disconnect: () => bleService.disconnect(),
    clearError: () => bleService.clearError(),
    sendBrailleLetter: (character: string) =>
      bleService.sendBrailleLetter(character),
    sendBraillePattern: (dots: readonly number[]) =>
      bleService.sendBraillePattern(dots),
    subscribeCommands: (listener: (command: HardwareCommand) => void) =>
      bleService.subscribeCommands(listener),
  };
}
