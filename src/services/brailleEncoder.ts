/**
 * Grade 1 English Braille (A-Z) byte encoder and Base64 codec for ESP32 BLE transport.
 *
 * Bit layout per byte:
 *   bit 0 = dot 1 (0x01)
 *   bit 1 = dot 2 (0x02)
 *   bit 2 = dot 3 (0x04)
 *   bit 3 = dot 4 (0x08)
 *   bit 4 = dot 5 (0x10)
 *   bit 5 = dot 6 (0x20)
 *
 * Only single English alphabet characters A-Z are encoded. Numbers, words,
 * Grade 2 contractions, and non-alphabet items return null and are never sent.
 */

import { HARDWARE_COMMANDS, type HardwareCommand } from '../constants/ble';

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export const GRADE1_ALPHABET_BRAILLE_BYTES: Readonly<Record<string, number>> = {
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

export type EncodedBrailleLetter = {
  letter: string;
  byte: number;
  base64: string;
};

/**
 * Returns the uppercase single letter A-Z if input is a valid Grade 1 English
 * alphabet character; otherwise returns null.
 */
export function normalizeGrade1Alphabet(input: string): string | null {
  if (typeof input !== 'string') {
    return null;
  }
  const normalized = input.trim().toUpperCase();
  if (!/^[A-Z]$/.test(normalized)) {
    return null;
  }
  return normalized;
}

/**
 * Maps a Grade 1 English alphabet character (A-Z) to its 6-bit Braille byte value.
 * Returns null for non-alphabet characters, numbers, or multi-character strings.
 */
export function encodeAlphabetToByte(character: string): number | null {
  const letter = normalizeGrade1Alphabet(character);
  if (!letter) {
    return null;
  }
  return GRADE1_ALPHABET_BRAILLE_BYTES[letter] ?? null;
}

/**
 * Encodes a single raw byte (0..255) into Base64 for react-native-ble-plx writes.
 * Example: 0x01 -> "AQ==", 0x03 -> "Aw==", 0x09 -> "CQ==".
 */
export function encodeByteToBase64(byteValue: number): string {
  const byte = byteValue & 0xff;
  const c1 = BASE64_ALPHABET[(byte >> 2) & 0x3f];
  const c2 = BASE64_ALPHABET[(byte & 0x03) << 4];
  return `${c1}${c2}==`;
}

/**
 * Encodes a single Grade 1 English alphabet character (A-Z) into its raw byte
 * and Base64 payload, or returns null if the input is not A-Z.
 */
export function encodeAlphabetToBase64(
  character: string,
): EncodedBrailleLetter | null {
  const letter = normalizeGrade1Alphabet(character);
  if (!letter) {
    return null;
  }
  const byte = GRADE1_ALPHABET_BRAILLE_BYTES[letter];
  if (byte === undefined) {
    return null;
  }
  return {
    letter,
    byte,
    base64: encodeByteToBase64(byte),
  };
}

/**
 * Decodes a Base64 string into an array of raw bytes (0..255).
 */
export function decodeBase64ToBytes(base64: string): number[] {
  if (typeof base64 !== 'string') {
    return [];
  }
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  if (!clean) {
    return [];
  }

  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c1 = BASE64_ALPHABET.indexOf(clean[i]);
    const c2 = BASE64_ALPHABET.indexOf(clean[i + 1]);
    const ch3 = clean[i + 2];
    const ch4 = clean[i + 3];
    const c3 = ch3 === '=' || ch3 === undefined ? -1 : BASE64_ALPHABET.indexOf(ch3);
    const c4 = ch4 === '=' || ch4 === undefined ? -1 : BASE64_ALPHABET.indexOf(ch4);

    if (c1 < 0 || c2 < 0) {
      break;
    }

    const b1 = (c1 << 2) | (c2 >> 4);
    bytes.push(b1 & 0xff);

    if (c3 >= 0) {
      const b2 = ((c2 & 0x0f) << 4) | (c3 >> 2);
      bytes.push(b2 & 0xff);
      if (c4 >= 0) {
        const b3 = ((c3 & 0x03) << 6) | c4;
        bytes.push(b3 & 0xff);
      }
    }
  }
  return bytes;
}

/**
 * Decodes a Base64 payload from a BLE notification into an ASCII/UTF-8 string.
 */
export function decodeBase64ToText(base64: string): string {
  const bytes = decodeBase64ToBytes(base64);
  if (bytes.length === 0) {
    return '';
  }
  // Strip trailing/embedded NUL bytes that embedded C/Arduino buffers may include.
  return bytes
    .filter((b) => b !== 0)
    .map((b) => String.fromCharCode(b))
    .join('');
}

/**
 * Parses a Base64 BLE notification payload into a known ESP32 hardware button
 * command ("NEXT", "BACK", or "REPEAT"), or null if unrecognized.
 */
export function parseHardwareCommand(
  base64Payload: string | null | undefined,
): HardwareCommand | null {
  if (!base64Payload) {
    return null;
  }
  const text = decodeBase64ToText(base64Payload).trim().toUpperCase();
  if (
    text === HARDWARE_COMMANDS.NEXT ||
    text === HARDWARE_COMMANDS.BACK ||
    text === HARDWARE_COMMANDS.REPEAT
  ) {
    return text;
  }
  return null;
}
