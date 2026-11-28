/**
 * BrailleSense Voice Service
 * 
 * Wraps react-native-tts (Text-to-Speech) and @react-native-voice/voice (Speech-to-Text)
 * with graceful fallbacks when the libraries are unavailable or permissions are denied.
 * 
 * All functions are safe to call even if the underlying libraries throw at import time.
 */

import { NativeModules, PermissionsAndroid, Platform } from 'react-native';

export type VoiceLanguage = 'English' | 'Hindi' | 'Marathi';
export type VoiceLangTag = 'en-US' | 'hi-IN' | 'mr-IN';

const VOICE_LANG_STORAGE_KEY = 'braillesense_voice_lang';
let memoryLang: VoiceLanguage = 'English';

export async function getSavedVoiceLanguage(): Promise<VoiceLanguage> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const storageModule = require('@react-native-async-storage/async-storage');
    const storage = storageModule.default ?? storageModule;
    if (storage?.getItem) {
      const val = await storage.getItem(VOICE_LANG_STORAGE_KEY);
      if (val === 'Hindi' || val === 'English' || val === 'Marathi') {
        memoryLang = val;
        return val;
      }
    }
  } catch {
    // fallback to memory
  }
  return memoryLang;
}

export async function saveVoiceLanguage(lang: VoiceLanguage): Promise<void> {
  memoryLang = lang;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const storageModule = require('@react-native-async-storage/async-storage');
    const storage = storageModule.default ?? storageModule;
    if (storage?.setItem) {
      await storage.setItem(VOICE_LANG_STORAGE_KEY, lang);
    }
  } catch {
    // ignore
  }
}

// ─── TTS ────────────────────────────────────────────────────────────────────

let ttsModule: any = null;
let ttsInitialised = false;
let ttsAvailable = false;

function getTts(): any {
  if (ttsInitialised) return ttsModule;
  ttsInitialised = true;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ttsModule = require('react-native-tts').default ?? require('react-native-tts');
    ttsAvailable = true;
  } catch {
    ttsAvailable = false;
  }
  return ttsModule;
}

export function isTtsAvailable(): boolean {
  getTts();
  return ttsAvailable;
}

/**
 * Speak a message using the device TTS engine.
 * @param text   The text to speak.
 * @param lang   BCP 47 language tag – 'en-US', 'hi-IN', or 'mr-IN'.
 */
export async function speak(text: string, lang: VoiceLangTag = 'en-US'): Promise<void> {
  const tts = getTts();
  if (!tts || !text?.trim()) return;
  try {
    await tts.stop();
    await tts.setDefaultLanguage(lang);
    tts.speak(text);
  } catch {
    // TTS unavailable on this device — fail silently.
  }
}

export async function stopSpeaking(): Promise<void> {
  const tts = getTts();
  if (!tts) return;
  try {
    await tts.stop();
  } catch {
    // ignore
  }
}

// ─── Lesson TTS helpers ──────────────────────────────────────────────────────

const DIGIT_WORDS_EN: Record<string, string> = {
  '0': 'zero',
  '1': 'one',
  '2': 'two',
  '3': 'three',
  '4': 'four',
  '5': 'five',
  '6': 'six',
  '7': 'seven',
  '8': 'eight',
  '9': 'nine',
  '10': 'ten',
};

const DIGIT_WORDS_HI: Record<string, string> = {
  '0': 'शून्य',
  '1': 'एक',
  '2': 'दो',
  '3': 'तीन',
  '4': 'चार',
  '5': 'पाँच',
  '6': 'छह',
  '7': 'सात',
  '8': 'आठ',
  '9': 'नौ',
  '10': 'दस',
};

const DIGIT_WORDS_MR: Record<string, string> = {
  '0': 'शून्य',
  '1': 'एक',
  '2': 'दोन',
  '3': 'तीन',
  '4': 'चार',
  '5': 'पाच',
  '6': 'सहा',
  '7': 'सात',
  '8': 'आठ',
  '9': 'नऊ',
  '10': 'दहा',
};

/**
 * Generate a child-friendly spoken explanation for a lesson item.
 * Uses the lesson language to decide the TTS language tag.
 */
export function buildLessonSpeech(
  character: string,
  explanation: string | undefined,
  lessonLanguage: VoiceLanguage = 'English',
): { text: string; langTag: VoiceLangTag } {
  const langTag: VoiceLangTag =
    lessonLanguage === 'Marathi'
      ? 'mr-IN'
      : lessonLanguage === 'Hindi'
      ? 'hi-IN'
      : 'en-US';
  const char = character?.trim() ?? '';

  // Determine whether the character is a digit
  const isNumber = /^\d+$/.test(char);
  const spokenNum = isNumber
    ? (lessonLanguage === 'Marathi'
        ? (DIGIT_WORDS_MR[char] ?? char)
        : lessonLanguage === 'Hindi'
        ? (DIGIT_WORDS_HI[char] ?? char)
        : (DIGIT_WORDS_EN[char] ?? char))
    : char;

  let text: string;

  if (explanation?.trim()) {
    // Use the existing explanation if present
    if (isNumber) {
      if (lessonLanguage === 'Marathi') {
        text = `ही संख्या ${spokenNum} आहे. ${explanation.trim()}`;
      } else if (lessonLanguage === 'Hindi') {
        text = `यह संख्या ${spokenNum} है। ${explanation.trim()}`;
      } else {
        text = `This is number ${spokenNum}. ${explanation.trim()}`;
      }
    } else {
      if (lessonLanguage === 'Marathi') {
        text = `हे अक्षर ${char} आहे. ${explanation.trim()}`;
      } else if (lessonLanguage === 'Hindi') {
        text = `यह अक्षर ${char} है। ${explanation.trim()}`;
      } else {
        text = `This is letter ${char}. ${explanation.trim()}`;
      }
    }
  } else {
    if (isNumber) {
      if (lessonLanguage === 'Marathi') {
        text = `ही संख्या ${spokenNum} आहे.`;
      } else if (lessonLanguage === 'Hindi') {
        text = `यह संख्या ${spokenNum} है।`;
      } else {
        text = `This is number ${spokenNum}.`;
      }
    } else {
      if (lessonLanguage === 'Marathi') {
        text = `हे अक्षर ${char} आहे.`;
      } else if (lessonLanguage === 'Hindi') {
        text = `यह अक्षर ${char} है।`;
      } else {
        text = `This is letter ${char}.`;
      }
    }
  }

  return { text, langTag };
}

export async function speakLessonItem(
  character: string,
  explanation: string | undefined,
  lessonLanguage: VoiceLanguage = 'English',
): Promise<void> {
  const { text, langTag } = buildLessonSpeech(character, explanation, lessonLanguage);
  await speak(text, langTag);
}

// ─── Test / Quiz TTS helpers ─────────────────────────────────────────────────

export async function speakTestFeedback(
  message: string,
  lang: VoiceLanguage = 'English',
): Promise<void> {
  const langTag: VoiceLangTag =
    lang === 'Marathi' ? 'mr-IN' : lang === 'Hindi' ? 'hi-IN' : 'en-US';
  await speak(message, langTag);
}

export async function speakTestResult(
  score: number,
  totalMarks: number,
  correctAnswers: number,
  totalQuestions: number,
  percentage: number,
  lang: VoiceLanguage = 'English',
): Promise<void> {
  const passed = percentage >= 60;
  let message: string;

  if (lang === 'Marathi') {
    const encouragement = percentage >= 80
      ? 'उत्कृष्ट कामगिरी!'
      : passed
      ? 'खूप छान!'
      : 'आणखी सराव करा, तुम्हाला नक्की जमेल!';
    message = `${encouragement} तुम्ही ${totalQuestions} पैकी ${correctAnswers} प्रश्नांची अचूक उत्तरे दिली. तुमचे गुण आहेत ${score}/${totalMarks}. टक्केवारी: ${percentage}%.`;
  } else if (lang === 'Hindi') {
    const encouragement = percentage >= 80
      ? 'शानदार काम किया!'
      : passed
      ? 'बहुत अच्छे!'
      : 'और अभ्यास करो, तुम कर सकते हो!';
    message = `${encouragement} तुमने ${totalQuestions} में से ${correctAnswers} सवालों के सही जवाब दिए। तुम्हारा स्कोर है ${score} में से ${totalMarks}। प्रतिशत: ${percentage}%.`;
  } else {
    const encouragement = percentage >= 80
      ? 'Outstanding work!'
      : passed
      ? 'Great effort!'
      : 'Keep practicing, you can do it!';
    message = `${encouragement} You got ${correctAnswers} out of ${totalQuestions} questions correct. Your score is ${score} out of ${totalMarks}. That is ${percentage} percent.`;
  }

  const langTag: VoiceLangTag =
    lang === 'Marathi' ? 'mr-IN' : lang === 'Hindi' ? 'hi-IN' : 'en-US';
  await speak(message, langTag);
}

// ─── STT ────────────────────────────────────────────────────────────────────

let voiceModule: any = null;
let voiceInitialised = false;
let voiceAvailable = false;

function getVoice(): any {
  if (voiceInitialised) return voiceModule;
  voiceInitialised = true;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-voice/voice');
    voiceModule = mod.default ?? mod;
    voiceAvailable = true;
  } catch {
    voiceAvailable = false;
  }
  return voiceModule;
}

export function isSttAvailable(): boolean {
  getVoice();
  const hasNative = !!(NativeModules?.Voice || NativeModules?.RCTVoice);
  return voiceAvailable && (Platform.OS === 'android' ? hasNative : true);
}

export type SttCallbacks = {
  onResult: (text: string) => void;
  onError: (error: string) => void;
  onEnd?: () => void;
};

let sttCallbacksRef: SttCallbacks | null = null;

/**
 * Initialise STT listeners. Call once when the screen mounts.
 * Pass null / call destroySttListeners when the screen unmounts.
 */
export function initialiseSttListeners(callbacks: SttCallbacks): void {
  const Voice = getVoice();
  if (!Voice) return;

  sttCallbacksRef = callbacks;

  Voice.onSpeechResults = (e: any) => {
    const results: string[] = e?.value ?? [];
    const best = results[0] ?? '';
    if (best) sttCallbacksRef?.onResult(best);
  };

  Voice.onSpeechError = (e: any) => {
    const msg: string = e?.error?.message ?? 'Recognition error.';
    sttCallbacksRef?.onError(msg);
  };

  Voice.onSpeechEnd = () => {
    sttCallbacksRef?.onEnd?.();
  };
}

export async function destroySttListeners(): Promise<void> {
  sttCallbacksRef = null;
  const Voice = getVoice();
  if (!Voice) return;
  try {
    await Voice.destroy();
  } catch {
    // ignore
  }
}

export async function requestMicrophonePermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const hasPermission = await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
    );
    if (hasPermission) return true;

    const status = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      {
        title: 'Microphone Permission',
        message:
          'BrailleSense needs access to your microphone so you can answer questions by speaking.',
        buttonPositive: 'Allow',
        buttonNegative: 'Deny',
      },
    );
    return status === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

export type StartListeningResult = {
  success: boolean;
  error?: string;
};

/**
 * Start listening with runtime microphone permission request.
 * Returns { success: boolean, error?: string }.
 */
export async function startListening(
  lang: VoiceLanguage = 'English',
): Promise<StartListeningResult> {
  const Voice = getVoice();
  const hasNative = !!(NativeModules?.Voice || NativeModules?.RCTVoice);
  if (!Voice || (Platform.OS === 'android' && !hasNative)) {
    return {
      success: false,
      error: 'Voice recognition is not available on this device.',
    };
  }

  // 1. Check and request Android runtime microphone permission
  const hasPermission = await requestMicrophonePermission();
  if (!hasPermission) {
    return {
      success: false,
      error: 'Microphone permission was denied. Please allow microphone access in device settings.',
    };
  }

  try {
    const locale =
      lang === 'Marathi' ? 'mr-IN' : lang === 'Hindi' ? 'hi-IN' : 'en-US';
    try {
      await Voice.stop();
    } catch {
      // ignore
    }
    await Voice.start(locale, {
      REQUEST_PERMISSIONS_AUTO: true,
      EXTRA_LANGUAGE_MODEL: 'LANGUAGE_MODEL_FREE_FORM',
      EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 30000,
      EXTRA_SPEECH_INPUT_POSSIBLE_COMPLETION_LENGTH_MILLIS: 30000,
    });
    return { success: true };
  } catch (err: any) {
    const message = err?.message || 'Could not start voice recognition.';
    return { success: false, error: message };
  }
}

export async function stopListening(): Promise<void> {
  const Voice = getVoice();
  if (!Voice) return;
  try {
    await Voice.stop();
  } catch {
    // ignore
  }
}

// ─── Answer matching ─────────────────────────────────────────────────────────

const NUMBER_WORDS: Record<string, string> = {
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  zero: '0',
  ten: '10',
};

const NUMBER_WORDS_HI: Record<string, string> = {
  एक: '1',
  दो: '2',
  तीन: '3',
  चार: '4',
  पाँच: '5',
  पांच: '5',
  छह: '6',
  'छः': '6',
  छे: '6',
  सात: '7',
  आठ: '8',
  नौ: '9',
  शून्य: '0',
  जीरो: '0',
  दस: '10',
};

const NUMBER_WORDS_MR: Record<string, string> = {
  एक: '1',
  दोन: '2',
  तीन: '3',
  चार: '4',
  पाच: '5',
  सहा: '6',
  सात: '7',
  आठ: '8',
  नऊ: '9',
  शून्य: '0',
  झिरो: '0',
  दहा: '10',
};

const LETTER_WORDS_HI: Record<string, string> = {
  ए: 'A',
  बी: 'B',
  सी: 'C',
  डी: 'D',
  ई: 'E',
  एफ: 'F',
  एफ़: 'F',
  जी: 'G',
  एच: 'H',
  आई: 'I',
  जे: 'J',
  के: 'K',
  एल: 'L',
  एम: 'M',
  एन: 'N',
  ओ: 'O',
  पी: 'P',
  क्यू: 'Q',
  आर: 'R',
  एस: 'S',
  टी: 'T',
  यू: 'U',
  वी: 'V',
  डब्लू: 'W',
  डब्ल्यू: 'W',
  एक्स: 'X',
  वाई: 'Y',
  ज़ेड: 'Z',
  जेड: 'Z',
};

const LETTER_WORDS_MR: Record<string, string> = {
  ए: 'A',
  बी: 'B',
  सी: 'C',
  डी: 'D',
  ई: 'E',
  एफ: 'F',
  जी: 'G',
  एच: 'H',
  आई: 'I',
  आय: 'I',
  जे: 'J',
  के: 'K',
  एल: 'L',
  एम: 'M',
  एन: 'N',
  ओ: 'O',
  पी: 'P',
  क्यू: 'Q',
  आर: 'R',
  एस: 'S',
  टी: 'T',
  यू: 'U',
  वी: 'V',
  व्ही: 'V',
  डब्लू: 'W',
  डब्ल्यू: 'W',
  एक्स: 'X',
  वाय: 'Y',
  झेड: 'Z',
  जेड: 'Z',
};

/**
 * Normalise a recognised speech string to a single candidate character/option.
 * Returns null if the result is unclear.
 */
export function normaliseSpokenAnswer(raw: string): string | null {
  if (!raw?.trim()) return null;

  const cleaned = raw.trim().toLowerCase();

  // Remove filler phrases in English, Hindi, and Marathi
  const stripped = cleaned
    .replace(/\b(option|answer|letter|number|the answer is|my answer is)\b/gi, '')
    .replace(/(ऑप्शन|विकल्प|पर्याय|उत्तर|जवाब|अक्षर|संख्या|नंबर|माझे उत्तर आहे|माझं उत्तर आहे|माझ उत्तर आहे|उत्तर आहे|मेरा उत्तर है|मेरा जवाब है|है|आहे)/gi, '')
    .trim();

  // 1. Check for number words (Marathi)
  for (const [word, digit] of Object.entries(NUMBER_WORDS_MR)) {
    if (stripped === word || raw.includes(word)) return digit;
  }

  // 2. Check for number words (Hindi)
  for (const [word, digit] of Object.entries(NUMBER_WORDS_HI)) {
    if (stripped === word || raw.includes(word)) return digit;
  }

  // 3. Check for Marathi phonetic letters (e.g. "ए", "बी", "सी", "व्ही", "आय")
  for (const [word, letter] of Object.entries(LETTER_WORDS_MR)) {
    if (stripped === word || stripped.includes(word)) return letter;
  }

  // 4. Check for Hindi phonetic letters (e.g. "ए", "बी", "सी", "डी")
  for (const [word, letter] of Object.entries(LETTER_WORDS_HI)) {
    if (stripped === word || stripped.includes(word)) return letter;
  }

  // 5. Check for number words (English)
  for (const [word, digit] of Object.entries(NUMBER_WORDS)) {
    if (stripped === word) return digit;
  }

  // 4. Single digit
  if (/^\d+$/.test(stripped)) return stripped;

  // 5. Single letter (e.g. "a", "A", "letter A", "letter a")
  const letterMatch = stripped.match(/^(?:letter\s+)?([a-z])$/i);
  if (letterMatch) return letterMatch[1].toUpperCase();

  // 6. Number pattern (e.g. "5", "number 5")
  const numMatch = stripped.match(/^(?:number\s+)?(\d+)$/i);
  if (numMatch) return numMatch[1];

  // 7. Single character (Hindi or English)
  if (stripped.length === 1) return stripped.toUpperCase();

  return null;
}

/**
 * Find the option _id whose label matches the normalised spoken answer.
 * Returns null if no match.
 */
export function matchSpokenAnswerToOption(
  spokenRaw: string,
  options: Array<{ _id: string; label: string }>,
): { optionId: string; matchedLabel: string } | null {
  if (!spokenRaw?.trim() || !options?.length) return null;

  // 1. Direct label match
  const cleanRaw = spokenRaw.trim().toLowerCase();
  const directMatch = options.find(
    (o) => o.label.trim().toLowerCase() === cleanRaw,
  );
  if (directMatch) {
    return { optionId: directMatch._id, matchedLabel: directMatch.label };
  }

  // 2. Normalised match (stripping filler words, mapping phonetic Hindi letters & numbers)
  const normalised = normaliseSpokenAnswer(spokenRaw);
  if (!normalised) return null;

  const match = options.find(
    (o) => o.label.trim().toUpperCase() === normalised.toUpperCase(),
  );

  if (!match) return null;
  return { optionId: match._id, matchedLabel: match.label };
}

