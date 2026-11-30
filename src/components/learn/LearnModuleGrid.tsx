import React from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BleConnectionCard } from '../BleConnectionCard';
import {
  getModuleCompletedCount,
  type LearnModuleDefinition,
  type LearnModuleId,
} from '../../constants/learnModules';
import { Colors } from '../../constants/theme';
import { learnMessage } from '../../constants/learnLocales';
import type { BleConnectionStatus } from '../../services/bleService';
import type { LearningModuleStatus, PreferredLanguage } from '../../types';

export type LearnModuleGridProps = {
  modules: LearnModuleDefinition[];
  preferredLanguage: PreferredLanguage;
  completedItems: string[];
  moduleStatuses: LearningModuleStatus[];
  loading: boolean;
  errorMessage: string;
  onRetry: () => void;
  onSelectModule: (moduleId: LearnModuleId) => void;
  bleStatus: BleConnectionStatus;
  bleDeviceName: string | null;
  bleErrorMessage: string;
  lastSentLetter: string | null;
  onConnectBle: () => void;
  onDisconnectBle: () => void;
  onClearBleError: () => void;
};

export function LearnModuleGrid({
  modules,
  preferredLanguage,
  completedItems,
  moduleStatuses,
  loading,
  errorMessage,
  onRetry,
  onSelectModule,
  bleStatus,
  bleDeviceName,
  bleErrorMessage,
  lastSentLetter,
  onConnectBle,
  onDisconnectBle,
  onClearBleError,
}: LearnModuleGridProps) {
  const totalAvailable = modules.reduce((sum, m) => sum + m.items.length, 0);
  const totalCompleted = modules.reduce(
    (sum, m) => sum + getModuleCompletedCount(m, completedItems),
    0,
  );

  return (
    <View style={styles.container}>
      {/* Clean Educational Header */}
      <View style={styles.headerRow}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>
            {learnMessage(preferredLanguage, 'learnBraille')}
          </Text>
        </View>
        <View style={styles.summaryPill}>
          <Text style={styles.summaryCount}>{totalCompleted}</Text>
          <Text style={styles.summaryLabel}>
            {totalAvailable > 0
              ? `/ ${totalAvailable} ${learnMessage(preferredLanguage, 'learntCount')}`
              : learnMessage(preferredLanguage, 'learntCount')}
          </Text>
        </View>
      </View>

      {/* Preserved ESP32 BLE Hardware Connection Card */}
      <BleConnectionCard
        status={bleStatus}
        preferredLanguage={preferredLanguage}
        deviceName={bleDeviceName}
        errorMessage={bleErrorMessage}
        lastSentLetter={lastSentLetter}
        onConnect={onConnectBle}
        onDisconnect={onDisconnectBle}
        onDismissError={onClearBleError}
      />

      {/* Non-blocking Backend Status Notices */}
      {loading && (
        <View style={styles.syncBanner}>
          <ActivityIndicator size="small" color={Colors.purple} />
          <Text style={styles.syncBannerText}>
            {learnMessage(preferredLanguage, 'loadingCurriculum')}
          </Text>
        </View>
      )}

      {!!errorMessage && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{errorMessage}</Text>
          <Pressable onPress={onRetry} style={styles.retryPill}>
            <Text style={styles.retryPillText}>
              {learnMessage(preferredLanguage, 'retry')}
            </Text>
          </Pressable>
        </View>
      )}

      {/* Two-Column Module Grid */}
      <View style={styles.grid}>
        {modules.map((mod) => {
          const total = mod.items.length;
          const done = getModuleCompletedCount(mod, completedItems);
          const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
          const moduleStatus = moduleStatuses.find((status) => status.id === mod.id);
          const isUnlocked =
            moduleStatus?.unlocked ??
            !['alphabets', 'numbers'].includes(mod.id);

          return (
            <Pressable
              key={mod.id}
              onPress={() => {
                if (isUnlocked) {
                  onSelectModule(mod.id);
                }
              }}
              style={({ pressed }) => [
                styles.moduleCard,
                { backgroundColor: mod.cardBg },
                !isUnlocked && styles.moduleCardLocked,
                pressed && styles.moduleCardPressed,
              ]}
              disabled={!isUnlocked}
              accessibilityRole="button"
              accessibilityLabel={learnMessage(preferredLanguage, 'moduleAccessibility', {
                module: mod.title,
                locked: isUnlocked ? '' : `, ${learnMessage(preferredLanguage, 'locked').toLowerCase()}`,
              })}
              accessibilityState={{ disabled: !isUnlocked }}
            >
              <View style={styles.cardTopRow}>
                <View
                  style={[styles.iconBadge, { backgroundColor: mod.accentBg }]}
                >
                  <Image
                    source={mod.icon}
                    style={styles.iconText}
                    resizeMode="contain"
                  />
                </View>

                {!isUnlocked ? (
                  <View style={styles.lockedPill}>
                    <Text style={styles.lockedPillText}>
                      {learnMessage(preferredLanguage, 'locked')}
                    </Text>
                  </View>
                ) : moduleStatus?.completed ? (
                  <View style={styles.donePill}>
                    <Text style={styles.donePillText}>
                      {learnMessage(preferredLanguage, 'done')}
                    </Text>
                  </View>
                ) : total === 0 ? (
                  <View style={styles.pendingPill}>
                    <Text style={styles.pendingPillText}>
                      {learnMessage(preferredLanguage, 'soon')}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.countPill}>
                    <Text
                      style={[styles.countPillText, { color: mod.accentColor }]}
                    >
                      {done}/{total}
                    </Text>
                  </View>
                )}
              </View>

              <Text style={styles.cardTitle} numberOfLines={2}>
                {mod.title}
              </Text>
              <Text style={styles.cardDesc} numberOfLines={2}>
                {mod.description}
              </Text>

              {/* Progress Indicator */}
              {total > 0 ? (
                <View style={styles.progressWrap}>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${pct}%`,
                          backgroundColor: mod.accentColor,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.progressCaption}>
                    {learnMessage(preferredLanguage, 'itemsLearnt', {
                      done,
                      total,
                      percent: pct,
                    })}
                  </Text>
                </View>
              ) : (
                <View style={styles.missingWrap}>
                  <Text style={styles.missingCaption}>
                    {learnMessage(preferredLanguage, 'contentUnpublished')}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  headerCopy: {
    flex: 1,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.coral,
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: Colors.ink,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    color: Colors.muted,
    lineHeight: 19,
  },
  summaryPill: {
    backgroundColor: Colors.purpleLight,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 74,
  },
  summaryCount: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.purple,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.purple,
  },
  syncBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.purpleLight,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  syncBannerText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.purple,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: Colors.dangerLight,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#F1C6C4',
    marginBottom: 12,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    color: Colors.danger,
    fontWeight: '600',
  },
  retryPill: {
    backgroundColor: Colors.danger,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  retryPillText: {
    color: Colors.white,
    fontSize: 11,
    fontWeight: '800',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
    marginBottom: 8,
  },
  moduleCard: {
    width: '48.3%',
    borderRadius: 22,
    padding: 15,
    borderWidth: 1,
    borderColor: 'rgba(48, 51, 74, 0.06)',
    // shadowColor: '#30334A',
    // shadowOffset: { width: 0, height: 3 },
    // shadowOpacity: 0.06,
    // shadowRadius: 8,
    elevation: 2,
    minHeight: 168,
    justifyContent: 'space-between',
  },
  moduleCardPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.985 }],
  },
  moduleCardLocked: {
    opacity: 0.55,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: {
    width: 34,
    height: 34,
  },
  countPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  countPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  donePill: {
    backgroundColor: Colors.green,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  donePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.white,
  },
  pendingPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pendingPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.muted,
  },
  lockedPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  lockedPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.muted,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.ink,
    marginBottom: 4,
  },
  cardDesc: {
    fontSize: 11,
    color: '#5B5E73',
    lineHeight: 15,
    marginBottom: 12,
  },
  progressWrap: {
    marginTop: 'auto',
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    overflow: 'hidden',
    marginBottom: 5,
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  progressCaption: {
    fontSize: 10,
    fontWeight: '700',
    color: '#5B5E73',
  },
  missingWrap: {
    marginTop: 'auto',
    backgroundColor: 'rgba(255, 255, 255, 0.65)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  missingCaption: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.muted,
  },
});
