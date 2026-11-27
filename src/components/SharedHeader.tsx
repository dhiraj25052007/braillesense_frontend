import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors } from '../constants/theme';

type SharedHeaderProps = {
  currentStreak: number | null;
};

export function SharedHeader({ currentStreak }: SharedHeaderProps) {
  return (
    <View style={styles.container}>
      <View style={styles.brand}>
        <View style={styles.brandIcon}>
          <Text style={styles.brandDots}>⠿</Text>
        </View>
        <View>
          <Text style={styles.brandName}>BrailleSense</Text>
          <Text style={styles.brandTagline}>Learn by touch!</Text>
        </View>
      </View>
      <View
        style={styles.streakPill}
        accessibilityLabel={currentStreak === null ? 'Learning streak unavailable' : `${currentStreak} day learning streak`}
      >
        <Text style={styles.streakEmoji}>🔥</Text>
        <Text style={styles.streakText}>
          {currentStreak === null
            ? '—'
            : `${currentStreak} ${currentStreak === 1 ? 'day' : 'days'}`}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: Colors.purpleLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandDots: {
    fontSize: 24,
    color: Colors.purple,
  },
  brandName: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.ink,
  },
  brandTagline: {
    fontSize: 12,
    color: Colors.muted,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFE9E4',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  streakEmoji: {
    fontSize: 16,
  },
  streakText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.coral,
  },
});
