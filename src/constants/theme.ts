export const Colors = {
  bg: '#FFF9F1',
  card: '#FFFFFF',
  white: '#FFFFFF',
  ink: '#30334A',
  muted: '#85879A',
  purple: '#7865C8',
  purpleLight: '#E9E2FF',
  coral: '#FF806D',
  coralLight: '#FFE1D9',
  green: '#3D9B79',
  mint: '#DDF5E9',
  blue: '#477EB8',
  blueLight: '#DCEEFF',
  yellow: '#D99B00',
  yellowLight: '#FFF0C2',
  border: '#F0E8DF',
  danger: '#D9534F',
  dangerLight: '#FDF2F2',
};

/**
 * Converts a 6-dot Braille pattern array (e.g. [1, 2] or [[1, 2]]) into standard Unicode Braille symbol(s).
 */
export function brailleDotsToUnicode(pattern: number[] | number[][]): string {
  if (!pattern || pattern.length === 0) return '⠀';
  if (Array.isArray(pattern[0])) {
    return (pattern as number[][])
      .map((cell) => brailleDotsToUnicode(cell))
      .join('');
  }
  let offset = 0;
  for (const dot of pattern as number[]) {
    if (dot >= 1 && dot <= 6) {
      offset += Math.pow(2, dot - 1);
    }
  }
  return String.fromCharCode(0x2800 + offset);
}
