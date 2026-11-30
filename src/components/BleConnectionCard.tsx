import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BLE_DEVICE_NAME } from '../constants/ble';
import { learnMessage } from '../constants/learnLocales';
import { Colors } from '../constants/theme';
import type { BleConnectionStatus } from '../services/bleService';
import type { PreferredLanguage } from '../types';

export type BleConnectionCardProps = {
  status: BleConnectionStatus;
  deviceName: string | null;
  errorMessage: string;
  lastSentLetter: string | null;
  currentCharacter?: string;
  preferredLanguage?: PreferredLanguage;
  isCurrentAlphabetSupported?: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  onDismissError?: () => void;
};

export function BleConnectionCard({
  status,
  deviceName,
  errorMessage,
  lastSentLetter,
  currentCharacter,
  preferredLanguage = 'English',
  isCurrentAlphabetSupported = true,
  onConnect,
  onDisconnect,
  onDismissError,
}: BleConnectionCardProps) {
  const isConnected = status === 'connected';
  const isScanning = status === 'scanning';
  const isConnecting = status === 'connecting';
  const isBusy = isScanning || isConnecting;

  const statusLabel = isConnected
    ? learnMessage(preferredLanguage, 'bleConnected')
    : isScanning
    ? learnMessage(preferredLanguage, 'bleScanning')
    : isConnecting
    ? learnMessage(preferredLanguage, 'bleConnecting')
    : status === 'error'
    ? learnMessage(preferredLanguage, 'bleNotConnected')
    : learnMessage(preferredLanguage, 'bleDisconnected');

  const handleActionPress = () => {
    if (isConnected || isScanning) {
      onDisconnect();
      return;
    }
    if (!isConnecting) {
      onConnect();
    }
  };

  const buttonLabel = isConnected
    ? learnMessage(preferredLanguage, 'bleDisconnect')
    : isScanning
    ? learnMessage(preferredLanguage, 'bleCancel')
    : isConnecting
    ? learnMessage(preferredLanguage, 'bleConnecting')
    : learnMessage(preferredLanguage, 'bleConnect');

  return (
    <View
      style={[
        styles.card,
        isConnected && styles.cardConnected,
        !!errorMessage && !isConnected && styles.cardError,
      ]}
    >
      <View style={styles.topRow}>
        <View style={styles.titleBlock}>
          <View style={styles.titleRow}>
            <View
              style={[
                styles.dot,
                isConnected && styles.dotConnected,
                isBusy && styles.dotBusy,
                !!errorMessage && !isConnected && styles.dotError,
              ]}
            />
            <Text style={styles.title}>
              {isConnected
                ? deviceName || BLE_DEVICE_NAME
                : learnMessage(preferredLanguage, 'bleHardware')}
            </Text>
          </View>
          <Text style={styles.subtitle}>
            {isConnected
              ? currentCharacter && !isCurrentAlphabetSupported
                ? learnMessage(preferredLanguage, 'bleUnsupportedCharacter', {
                    character: currentCharacter,
                  })
                : lastSentLetter
                ? learnMessage(preferredLanguage, 'bleDisplayingLetter', {
                    letter: lastSentLetter,
                  })
                : learnMessage(preferredLanguage, 'bleReady')
              : isScanning
              ? learnMessage(preferredLanguage, 'bleSearching', {
                  device: BLE_DEVICE_NAME,
                })
              : isConnecting
              ? learnMessage(preferredLanguage, 'blePairing', {
                  device: BLE_DEVICE_NAME,
                })
              : learnMessage(preferredLanguage, 'blePair', {
                  device: BLE_DEVICE_NAME,
                })}
          </Text>
        </View>

        <View style={styles.controlsCol}>
          <View
            style={[
              styles.statusPill,
              isConnected && styles.statusPillConnected,
              isBusy && styles.statusPillBusy,
            ]}
          >
            {isBusy && (
              <ActivityIndicator
                size="small"
                color={Colors.purple}
                style={styles.spinner}
              />
            )}
            <Text
              style={[
                styles.statusPillText,
                isConnected && styles.statusPillTextConnected,
                isBusy && styles.statusPillTextBusy,
              ]}
            >
              {statusLabel}
            </Text>
          </View>

          <Pressable
            onPress={handleActionPress}
            disabled={isConnecting}
            style={[
              styles.actionBtn,
              isConnected && styles.actionBtnDisconnect,
              isScanning && styles.actionBtnCancel,
              isConnecting && styles.actionBtnDisabled,
            ]}
            accessibilityRole="button"
            accessibilityLabel={`${buttonLabel} ${BLE_DEVICE_NAME}`}
          >
            <Text
              style={[
                styles.actionBtnText,
                (isConnected || isScanning) && styles.actionBtnTextSecondary,
              ]}
            >
              {buttonLabel}
            </Text>
          </Pressable>
        </View>
      </View>

      {!!errorMessage && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          {onDismissError && (
            <Pressable onPress={onDismissError} style={styles.dismissBtn}>
              <Text style={styles.dismissText}>
                {learnMessage(preferredLanguage, 'dismiss')}
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.card,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
  },
  cardConnected: {
    borderColor: Colors.green,
    backgroundColor: '#F5FCF8',
  },
  cardError: {
    borderColor: '#F1C6C4',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleBlock: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 3,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#B9BAC7',
  },
  dotConnected: {
    backgroundColor: Colors.green,
  },
  dotBusy: {
    backgroundColor: Colors.purple,
  },
  dotError: {
    backgroundColor: Colors.danger,
  },
  title: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.ink,
  },
  subtitle: {
    fontSize: 11,
    color: Colors.muted,
    lineHeight: 15,
  },
  controlsCol: {
    alignItems: 'flex-end',
    gap: 6,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3EFEA',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusPillConnected: {
    backgroundColor: Colors.mint,
  },
  statusPillBusy: {
    backgroundColor: Colors.purpleLight,
  },
  spinner: {
    marginRight: 4,
    transform: [{ scale: 0.7 }],
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.muted,
  },
  statusPillTextConnected: {
    color: Colors.green,
  },
  statusPillTextBusy: {
    color: Colors.purple,
  },
  actionBtn: {
    backgroundColor: Colors.purple,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  actionBtnDisconnect: {
    backgroundColor: Colors.dangerLight,
    borderWidth: 1,
    borderColor: Colors.danger,
  },
  actionBtnCancel: {
    backgroundColor: '#ECE7E1',
  },
  actionBtnDisabled: {
    opacity: 0.6,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  actionBtnTextSecondary: {
    color: Colors.ink,
  },
  errorBox: {
    marginTop: 10,
    backgroundColor: Colors.dangerLight,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  errorText: {
    flex: 1,
    fontSize: 11,
    color: Colors.danger,
    lineHeight: 15,
    fontWeight: '600',
  },
  dismissBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  dismissText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.danger,
  },
});
