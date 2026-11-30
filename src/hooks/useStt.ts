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
import { learnMessage } from '../constants/learnLocales';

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
  const languageRef = useRef(language);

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
  useEffect(() => { languageRef.current = language; }, [language]);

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
        const friendly = mapSttError(error, languageRef.current);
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
      const msg = learnMessage(language, 'sttNotAvailable');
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
      const msg = startResult.error
        ? mapSttError(startResult.error, language)
        : learnMessage(language, 'sttFailed');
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
function mapSttError(raw: string, language: VoiceLanguage): string {
  const lower = raw.toLowerCase();
  if (lower.includes('voice recognition is not available')) {
    return learnMessage(language, 'sttNotAvailable');
  }
  if (lower.includes('permission') || lower.includes('denied')) {
    return learnMessage(language, 'sttPermission');
  }
  if (lower.includes('no speech') || lower.includes('no match') || lower.includes('7')) {
    return learnMessage(language, 'sttNoSpeech');
  }
  if (lower.includes('network') || lower.includes('connection')) {
    return learnMessage(language, 'sttNetwork');
  }
  if (lower.includes('timeout') || lower.includes('8')) {
    return learnMessage(language, 'sttTimeout');
  }
  if (lower.includes('recognizer busy') || lower.includes('busy') || lower.includes('5')) {
    return learnMessage(language, 'sttBusy');
  }
  if (lower.includes('language') || lower.includes('locale') || lower.includes('not supported') || lower.includes('unavailable')) {
    return learnMessage(language, 'sttUnsupported');
  }
  return learnMessage(language, 'sttFailed');
}
