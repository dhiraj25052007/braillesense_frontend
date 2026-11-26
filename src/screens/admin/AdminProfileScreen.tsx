import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Colors } from '../../constants/theme';
import type { UserProfile } from '../../types';

export type AdminProfileScreenProps = {
  user: UserProfile;
  verifying: boolean;
  verifiedStatus: string | null;
  onVerifyAccess: () => void;
  onLogout: () => void;
};

export function AdminProfileScreen({
  user,
  verifying,
  verifiedStatus,
  onVerifyAccess,
  onLogout,
}: AdminProfileScreenProps) {
  return (
    <>
      <Text style={styles.pageTitle}>Administrator Profile</Text>
      <Text style={styles.pageSubtitle}>
        Your account details and security credentials.
      </Text>

      <View style={styles.profileHero}>
        <View style={styles.profileAvatar}>
          <Text style={styles.profileAvatarText}>🛡️</Text>
        </View>
        <Text style={styles.profileName}>{user.name}</Text>
        <Text style={styles.profileEmail}>{user.email}</Text>
        <View style={styles.roleBadge}>
          <Text style={styles.roleBadgeText}>
            System Role: {user.role.toUpperCase()}
          </Text>
        </View>
      </View>

      <Text style={styles.sectionHeader}>Account Details</Text>

      <View style={styles.detailCard}>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>User ID</Text>
          <Text style={styles.detailValue} numberOfLines={1}>
            {user.id}
          </Text>
        </View>
        <View style={styles.detailDivider} />
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Full Name</Text>
          <Text style={styles.detailValue}>{user.name}</Text>
        </View>
        <View style={styles.detailDivider} />
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Email Address</Text>
          <Text style={styles.detailValue}>{user.email}</Text>
        </View>
        <View style={styles.detailDivider} />
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Role Level</Text>
          <Text
            style={[
              styles.detailValue,
              { color: Colors.purple, fontWeight: '700' },
            ]}
          >
            Administrator (Full Backend Access)
          </Text>
        </View>
      </View>

      <Text style={styles.sectionHeader}>Security & Verification</Text>

      <Pressable
        style={styles.verifyButton}
        onPress={onVerifyAccess}
        disabled={verifying}
      >
        {verifying ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.verifyButtonText}>
            🔒 Test Admin JWT Permissions (/api/auth/admin-test)
          </Text>
        )}
      </Pressable>

      {verifiedStatus ? (
        <View style={styles.verifiedBox}>
          <Text style={styles.verifiedText}>{verifiedStatus}</Text>
        </View>
      ) : null}

      <Text style={styles.sectionHeader}>Session</Text>

      <Pressable style={styles.logoutButton} onPress={onLogout}>
        <Text style={styles.logoutButtonText}>
          Log Out of Administrator Account
        </Text>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  pageTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.ink,
  },
  pageSubtitle: {
    fontSize: 12,
    color: Colors.muted,
    marginTop: 2,
    marginBottom: 16,
  },
  profileHero: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 20,
  },
  profileAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.purpleLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  profileAvatarText: {
    fontSize: 32,
  },
  profileName: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.ink,
  },
  profileEmail: {
    fontSize: 13,
    color: Colors.muted,
    marginTop: 2,
    marginBottom: 10,
  },
  roleBadge: {
    backgroundColor: Colors.purple,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  roleBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  sectionHeader: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.ink,
    marginBottom: 12,
  },
  detailCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 20,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  detailLabel: {
    fontSize: 13,
    color: Colors.muted,
    fontWeight: '600',
  },
  detailValue: {
    fontSize: 13,
    color: Colors.ink,
    fontWeight: '700',
    maxWidth: '60%',
    textAlign: 'right',
  },
  detailDivider: {
    height: 1,
    backgroundColor: '#F5F2EF',
  },
  verifyButton: {
    backgroundColor: Colors.purple,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 12,
  },
  verifyButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  verifiedBox: {
    backgroundColor: Colors.blueLight,
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.blue,
  },
  verifiedText: {
    fontSize: 13,
    color: Colors.blue,
    fontWeight: '600',
  },
  logoutButton: {
    backgroundColor: Colors.dangerLight,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 20,
  },
  logoutButtonText: {
    color: Colors.danger,
    fontWeight: '800',
    fontSize: 14,
  },
});
