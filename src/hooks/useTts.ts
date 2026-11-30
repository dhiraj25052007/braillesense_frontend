/**
 * useTts – Custom hook for Text-to-Speech in BrailleSense.
 *
 * Provides:
 *  - speak / stopSpeaking
 *  - autoSpeak setting (persisted in component state)
 *  - Speaking indicator
 *  - Cleanup on unmount
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isTtsAvailable,
  speak as rawSpeak,
  stopSpeaking as rawStop,
  type VoiceLangTag,
} from '../services/voiceService';

export type UseTtsOptions = {
  defaultAutoSpeak?: boolean;
};

export function useTts({ defaultAutoSpeak = true }: UseTtsOptions = {}) {
  const [speaking, setSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(defaultAutoSpeak);
  const available = isTtsAvailable();

  // Track mount status to avoid state updates after unmount
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      rawStop().catch(() => {});
    };
  }, []);

  const speak = useCallback(
    async (text: string, lang: VoiceLangTag = 'en-US') => {
      if (!available || !text?.trim()) return;
      if (mountedRef.current) setSpeaking(true);
      try {
        await rawSpeak(text, lang);
      } finally {
        // Give a tiny delay so the speaking indicator is visible
        setTimeout(() => {
          if (mountedRef.current) setSpeaking(false);
        }, 200);
      }
    },
    [available],
  );

  const stop = useCallback(async () => {
    await rawStop();
    if (mountedRef.current) setSpeaking(false);
  }, []);

  return { speak, stop, speaking, autoSpeak, setAutoSpeak, available };
}
