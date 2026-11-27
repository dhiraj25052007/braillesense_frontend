/**
 * useBle – Hook for interacting with the shared ESP32_Braille connection and
 * subscribing to hardware button notifications ("NEXT", "BACK", "REPEAT").
 */

import { useEffect, useRef } from 'react';
import type { HardwareCommand } from '../constants/ble';
import { useBleContext, type BleContextValue } from '../context/BleContext';

export type UseBleOptions = {
  onHardwareCommand?: (command: HardwareCommand) => void;
};

export function useBle(options: UseBleOptions = {}): BleContextValue {
  const ctx = useBleContext();
  const { subscribeCommands } = ctx;
  const hasCommandHandler = options.onHardwareCommand !== undefined;

  const commandHandlerRef = useRef(options.onHardwareCommand);
  useEffect(() => {
    commandHandlerRef.current = options.onHardwareCommand;
  }, [options.onHardwareCommand]);

  useEffect(() => {
    if (!hasCommandHandler) {
      return;
    }
    return subscribeCommands((cmd) => {
      commandHandlerRef.current?.(cmd);
    });
    // Subscribe once per mount; latest callback is read via ref.
  }, [subscribeCommands, hasCommandHandler]);

  return ctx;
}
