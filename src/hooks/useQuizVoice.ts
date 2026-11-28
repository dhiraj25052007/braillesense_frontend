/**
 * useQuizVoice – Shared Speech-to-Text answer matching & Voice Language hook
 * reused across PracticeScreen (Test tab) and IntegratedTestScreen (Learn checkpoints).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { getVoiceMatchFeedback } from '../services/quizSession';
import {
  getSavedVoiceLanguage,
  matchSpokenAnswerToOption,
  saveVoiceLanguage,
  speakTestFeedback,
  stopSpeaking,
  type VoiceLanguage,
} from '../services/voiceService';
import type { TestQuestion } from '../types';
import { useStt } from './useStt';

export type UseQuizVoiceOptions = {
  currentQuestion: TestQuestion | undefined;
  onOptionMatched: (questionId: string, optionId: string, label: string) => void;
  speakOnMatch?: boolean;
  autoRestart?: boolean;
};

export function useQuizVoice({
  currentQuestion,
  onOptionMatched,
  speakOnMatch = true,
  autoRestart = false,
}: UseQuizVoiceOptions) {
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>('English');
  const [voiceAnswerFeedback, setVoiceAnswerFeedback] = useState('');
  const [voiceAnswerSuccess, setVoiceAnswerSuccess] = useState(true);

  useEffect(() => {
    getSavedVoiceLanguage().then((saved) => {
      if (saved) {
        setVoiceLanguage(saved);
      }
    });
  }, []);

  const handleToggleVoiceLanguage = useCallback(async () => {
    const nextLang: VoiceLanguage =
      voiceLanguage === 'English'
        ? 'Hindi'
        : voiceLanguage === 'Hindi'
          ? 'Marathi'
          : 'English';
    setVoiceLanguage(nextLang);
    await saveVoiceLanguage(nextLang);
  }, [voiceLanguage]);

  const currentQuestionRef = useRef(currentQuestion);
  const onOptionMatchedRef = useRef(onOptionMatched);
  const recognitionQuestionIdRef = useRef<string | null>(null);
  useEffect(() => {
    currentQuestionRef.current = currentQuestion;
    recognitionQuestionIdRef.current = null;
  }, [currentQuestion]);
  useEffect(() => {
    onOptionMatchedRef.current = onOptionMatched;
  }, [onOptionMatched]);

  const handleSpokenSpeechResult = useCallback(
    async (spokenRaw: string) => {
      const q = currentQuestionRef.current;
      if (!q || recognitionQuestionIdRef.current !== q._id) {
        return;
      }

      const match = matchSpokenAnswerToOption(spokenRaw, q.options);

      if (match) {
        onOptionMatchedRef.current(q._id, match.optionId, match.matchedLabel);
        const feedback = getVoiceMatchFeedback(
          true,
          spokenRaw,
          match.matchedLabel,
          voiceLanguage,
        );
        setVoiceAnswerSuccess(true);
        setVoiceAnswerFeedback(feedback.uiText);
        if (speakOnMatch) {
          await speakTestFeedback(feedback.spokenText, voiceLanguage);
        }
      } else {
        const feedback = getVoiceMatchFeedback(
          false,
          spokenRaw,
          null,
          voiceLanguage,
        );
        setVoiceAnswerSuccess(false);
        setVoiceAnswerFeedback(feedback.uiText);
        if (speakOnMatch) {
          await speakTestFeedback(feedback.spokenText, voiceLanguage);
        }
      }
    },
    [voiceLanguage, speakOnMatch],
  );

  const {
    listening: isListeningAnswer,
    startListening: rawStartListening,
    stopListening: rawStopListening,
    sttError: voiceError,
    clearError: clearVoiceError,
    available: sttAvailable,
  } = useStt({
    language: voiceLanguage,
    autoRestart,
    maxDurationMs: 45000,
    onResult: (text) => {
      handleSpokenSpeechResult(text);
    },
  });

  // Ensure any ongoing TTS is stopped before opening the microphone.
  const startListeningAnswer = useCallback(async () => {
    await stopSpeaking().catch(() => {});
    if (currentQuestionRef.current) {
      recognitionQuestionIdRef.current = currentQuestionRef.current._id;
    }
    await rawStartListening();
  }, [rawStartListening]);

  const stopListeningAnswer = useCallback(async () => {
    recognitionQuestionIdRef.current = null;
    await rawStopListening();
  }, [rawStopListening]);

  const clearVoiceFeedback = useCallback(() => {
    setVoiceAnswerFeedback('');
    clearVoiceError();
  }, [clearVoiceError]);

  return {
    voiceLanguage,
    handleToggleVoiceLanguage,
    voiceAnswerFeedback,
    setVoiceAnswerFeedback,
    voiceAnswerSuccess,
    setVoiceAnswerSuccess,
    clearVoiceFeedback,
    isListeningAnswer,
    startListeningAnswer,
    stopListeningAnswer,
    voiceError,
    sttAvailable,
  };
}
