/**
 * useStt – Custom hook for Speech-to-Text in BrailleSense.
 *
 * Provides:
 *  - startListening / stopListening
 *  - Listening indicator
 *  - Recognised text result
 *  - Error handling with graceful fallback
 *  - Cleanup on unmount
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  destroySttListeners,
  initialiseSttListeners,
  isSttAvailable,
  startListening as rawStart,
  stopListening as rawStop,
  VoiceLanguage,
} from '../services/voiceService';

export type UseSttOptions = {
  language?: VoiceLanguage;
  onResult?: (text: string) => void;
  onError?: (error: string) => void;
  autoRestart?: boolean;
  maxDurationMs?: number;
};

export function useStt({
  language = 'English',
  onResult,
  onError,
  autoRestart = false,
  maxDurationMs = 45000,
}: UseSttOptions = {}) {
  const [listening, setListening] = useState(false);
  const [partialResult, setPartialResult] = useState('');
  const [sttError, setSttError] = useState('');
  const available = isSttAvailable();

  const mountedRef = useRef(true);
  const listeningRef = useRef(false);
  const acceptedRef = useRef(false);
  const sessionStartedRef = useRef(0);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Stable callback refs so initialiseSttListeners doesn't need to re-run
  const onResultRef = useRef(onResult);
  const onErrorRef = useRef(onError);
  const restartListeningRef = useRef<(() => Promise<void>) | null>(null);
  const autoRestartRef = useRef(autoRestart);
  const maxDurationRef = useRef(maxDurationMs);
  useEffect(() => { onResultRef.current = onResult; }, [onResult]);
  useEffect(() => { onErrorRef.current = onError; }, [onError]);
  useEffect(() => { autoRestartRef.current = autoRestart; }, [autoRestart]);
  useEffect(() => { maxDurationRef.current = maxDurationMs; }, [maxDurationMs]);

  useEffect(() => {
    mountedRef.current = true;

    initialiseSttListeners({
      onResult: (text) => {
        if (!mountedRef.current) return;
        acceptedRef.current = true;
        setPartialResult(text);
        setListening(false);
        listeningRef.current = false;
        onResultRef.current?.(text);
      },
      onError: (error) => {
        if (!mountedRef.current) return;
        const friendly = mapSttError(error);
        setSttError(friendly);
        setListening(false);
        listeningRef.current = false;
        onErrorRef.current?.(friendly);
        if (
          autoRestartRef.current &&
          !acceptedRef.current &&
          Date.now() - sessionStartedRef.current < maxDurationRef.current
        ) {
          if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
          restartTimerRef.current = setTimeout(() => {
            restartListeningRef.current?.().catch(() => {});
          }, 500);
        }
      },
      onEnd: () => {
        if (!mountedRef.current) return;
        setListening(false);
        listeningRef.current = false;
        if (
          autoRestartRef.current &&
          !acceptedRef.current &&
          Date.now() - sessionStartedRef.current < maxDurationRef.current
        ) {
          if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
          restartTimerRef.current = setTimeout(() => {
            restartListeningRef.current?.().catch(() => {});
          }, 500);
        }
      },
    });

    return () => {
      mountedRef.current = false;
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      destroySttListeners().catch(() => {});
    };
  }, []); // mount once only

  const startListening = useCallback(async () => {
    if (!available) {
      const msg = 'Voice recognition is not available on this device.';
      setSttError(msg);
      onErrorRef.current?.(msg);
      return;
    }

    if (listeningRef.current) return; // prevent double-start

    acceptedRef.current = false;
    sessionStartedRef.current = Date.now();
    setSttError('');
    setPartialResult('');

    const startResult = await rawStart(language);
    if (!startResult.success) {
      const msg = startResult.error || 'Could not start voice recognition.';
      if (mountedRef.current) setSttError(msg);
      onErrorRef.current?.(msg);
      return;
    }

    if (mountedRef.current) {
      setListening(true);
      listeningRef.current = true;
    }
  }, [available, language]);
  restartListeningRef.current = startListening;

  const stopListening = useCallback(async () => {
    acceptedRef.current = true;
    if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
    await rawStop();
    if (mountedRef.current) {
      setListening(false);
      listeningRef.current = false;
    }
  }, []);

  const clearError = useCallback(() => setSttError(''), []);
  const clearResult = useCallback(() => setPartialResult(''), []);

  return {
    listening,
    partialResult,
    sttError,
    available,
    startListening,
    stopListening,
    clearError,
    clearResult,
  };
}

// Map low-level STT error codes to child-friendly messages
function mapSttError(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes('permission') || lower.includes('denied')) {
    return 'Microphone permission is required. Please allow it in your phone settings.';
  }
  if (lower.includes('no speech') || lower.includes('no match') || lower.includes('7')) {
    return "I didn't hear anything. Please try again.";
  }
  if (lower.includes('network') || lower.includes('connection')) {
    return 'Could not connect for voice recognition. Please check your internet.';
  }
  if (lower.includes('timeout') || lower.includes('8')) {
    return 'Listening timed out. Please try speaking sooner.';
  }
  if (lower.includes('recognizer busy') || lower.includes('busy') || lower.includes('5')) {
    return 'Voice recognition is busy. Please wait and try again.';
  }
  if (lower.includes('language') || lower.includes('locale') || lower.includes('not supported') || lower.includes('unavailable')) {
    return 'Selected voice language is unavailable on this device. Please check speech settings.';
  }
  return 'Voice recognition failed. Please repeat your answer.';
}
