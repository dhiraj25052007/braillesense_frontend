import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';

export type BrailleCellProps = {
  pattern: number[] | number[][];
  size?: number;
  activeColor?: string;
  inactiveColor?: string;
};

function SingleBrailleCell({
  dots,
  size,
  activeColor,
  inactiveColor,
}: {
  dots: number[];
  size: number;
  activeColor: string;
  inactiveColor: string;
}) {
  const dotStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
  };

  return (
    <View style={styles.brailleCell}>
      {[
        [1, 4],
        [2, 5],
        [3, 6],
      ].map(([left, right], rowIndex) => (
        <View key={rowIndex} style={styles.brailleRow}>
          {[left, right].map((dot) => (
            <View
              key={dot}
              style={[
                styles.brailleDotBase,
                dotStyle,
                {
                  backgroundColor: dots.includes(dot) ? activeColor : inactiveColor,
                },
              ]}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

/**
 * Standard 6-dot Braille cell formatted in 2 columns and 3 rows.
 * Dots 1, 2, 3 in left column; 4, 5, 6 in right column.
 * Supports both single cell (number[]) and multi-cell/nested (number[][]).
 */
export function BrailleCell({
  pattern,
  size = 13,
  activeColor = Colors.purple,
  inactiveColor = '#E9E5F0',
}: BrailleCellProps) {
  // If pattern is nested: number[][]
  if (Array.isArray(pattern) && pattern.length > 0 && Array.isArray(pattern[0])) {
    const cells = pattern as number[][];
    if (cells.length === 1) {
      return (
        <SingleBrailleCell
          dots={cells[0]}
          size={size}
          activeColor={activeColor}
          inactiveColor={inactiveColor}
        />
      );
    }

    return (
      <View style={styles.multiCellRow}>
        {cells.map((cellDots, idx) => (
          <View key={idx} style={styles.cellWrapper}>
            <SingleBrailleCell
              dots={cellDots}
              size={size}
              activeColor={activeColor}
              inactiveColor={inactiveColor}
            />
          </View>
        ))}
      </View>
    );
  }

  // Single cell: number[]
  const flatDots = (pattern as number[]) || [];
  return (
    <SingleBrailleCell
      dots={flatDots}
      size={size}
      activeColor={activeColor}
      inactiveColor={inactiveColor}
    />
  );
}

export type BrailleMiniCellProps = {
  pattern: number[] | number[][];
  size?: number;
  activeColor?: string;
  inactiveColor?: string;
};

/**
 * Compact mini Braille cell used for lists, tags, and small preview chips.
 */
export function BrailleMiniCell({
  pattern,
  size = 11,
  activeColor = Colors.purple,
  inactiveColor = '#E5E2ED',
}: BrailleMiniCellProps) {
  // Handle nested or flat pattern
  const dots: number[] =
    Array.isArray(pattern) && pattern.length > 0 && Array.isArray(pattern[0])
      ? (pattern as number[][])[0]
      : ((pattern as number[]) || []);

  const dotStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
  };

  return (
    <View style={styles.brailleGrid}>
      {[
        [1, 4],
        [2, 5],
        [3, 6],
      ].map(([left, right], rowIndex) => (
        <View key={rowIndex} style={styles.brailleRow}>
          {[left, right].map((dot) => (
            <View
              key={dot}
              style={[
                styles.brailleMiniDot,
                dotStyle,
                {
                  backgroundColor: dots.includes(dot) ? activeColor : inactiveColor,
                },
              ]}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  brailleCell: {
    width: 62,
    flexDirection: 'column',
    justifyContent: 'center',
  },
  brailleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  multiCellRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  cellWrapper: {
    alignItems: 'center',
  },
  brailleDotBase: {
    margin: 3,
  },
  brailleGrid: {
    flexDirection: 'column',
    width: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  brailleMiniDot: {
    margin: 1,
  },
});
