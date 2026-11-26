import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors } from '../../constants/theme';

export function AdminPlatformScreen() {
  const endpoints = [
    {
      method: 'POST',
      path: '/api/auth/login',
      desc: 'Authentication & role assignment',
      status: 'Operational',
      role: 'Public',
    },
    {
      method: 'GET',
      path: '/api/auth/me',
      desc: 'Fetch current profile & child details',
      status: 'Operational',
      role: 'User / Admin',
    },
    {
      method: 'GET',
      path: '/api/auth/admin-test',
      desc: 'Admin authorization check',
      status: 'Operational',
      role: 'Admin Only',
    },
    {
      method: 'GET',
      path: '/api/lessons/admin',
      desc: 'Retrieve all lessons (including drafts)',
      status: 'Operational',
      role: 'Admin Only',
    },
    {
      method: 'POST',
      path: '/api/lessons',
      desc: 'Create new Braille lesson',
      status: 'Operational',
      role: 'Admin Only',
    },
    {
      method: 'PUT',
      path: '/api/lessons/:id',
      desc: 'Update lesson or publish status',
      status: 'Operational',
      role: 'Admin Only',
    },
    {
      method: 'DELETE',
      path: '/api/lessons/:id',
      desc: 'Delete lesson from database',
      status: 'Operational',
      role: 'Admin Only',
    },
    {
      method: 'GET',
      path: '/api/lessons',
      desc: 'Retrieve published lessons for learners',
      status: 'Operational',
      role: 'User / Learner',
    },
    {
      method: 'GET',
      path: '/api/lessons/:id',
      desc: 'Retrieve single lesson details',
      status: 'Operational',
      role: 'User / Admin',
    },
    {
      method: 'GET',
      path: '/api/users',
      desc: 'Full user directory management',
      status: 'Not Implemented',
      role: 'Backend Pending',
    },
    {
      method: 'GET',
      path: '/api/activity',
      desc: 'Cross-user learning telemetry',
      status: 'Not Implemented',
      role: 'Backend Pending',
    },
  ];

  return (
    <>
      <Text style={styles.pageTitle}>Platform & User Management</Text>
      <Text style={styles.pageSubtitle}>
        Backend system status and administrative endpoints.
      </Text>

      <View style={styles.infoCard}>
        <View style={styles.rowAlign}>
          <Text style={styles.infoCardIcon}>ℹ️</Text>
          <Text style={styles.infoCardHeading}>Backend API Scope</Text>
        </View>
        <Text style={styles.infoCardText}>
          BrailleSense is currently configured with authenticated endpoints for
          lesson curriculum authoring and administrator access verification.
        </Text>
        <Text style={[styles.infoCardText, { marginTop: 8 }]}>
          User management and individual child activity tracking endpoints are
          restricted or not exposed by the current backend server. Learner profiles
          and progress are safely contained to each parent's authenticated session.
        </Text>
      </View>

      <Text style={styles.sectionHeader}>API Endpoints Registry</Text>

      <View style={styles.endpointList}>
        {endpoints.map((ep, idx) => (
          <View key={idx} style={styles.endpointItem}>
            <View style={styles.endpointTop}>
              <View
                style={[
                  styles.methodBadge,
                  {
                    backgroundColor:
                      ep.method === 'GET'
                        ? Colors.blueLight
                        : ep.method === 'POST'
                        ? Colors.mint
                        : ep.method === 'PUT'
                        ? Colors.yellowLight
                        : Colors.coralLight,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.methodText,
                    {
                      color:
                        ep.method === 'GET'
                          ? Colors.blue
                          : ep.method === 'POST'
                          ? Colors.green
                          : ep.method === 'PUT'
                          ? Colors.yellow
                          : Colors.coral,
                    },
                  ]}
                >
                  {ep.method}
                </Text>
              </View>
              <Text style={styles.endpointPath}>{ep.path}</Text>
            </View>
            <Text style={styles.endpointDesc}>{ep.desc}</Text>
            <View style={styles.endpointBottom}>
              <Text style={styles.endpointRole}>{ep.role}</Text>
              <Text
                style={[
                  styles.endpointStatus,
                  {
                    color:
                      ep.status === 'Operational' ? Colors.green : Colors.muted,
                  },
                ]}
              >
                ● {ep.status}
              </Text>
            </View>
          </View>
        ))}
      </View>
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
  infoCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 20,
  },
  rowAlign: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  infoCardIcon: {
    fontSize: 18,
  },
  infoCardHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.ink,
  },
  infoCardText: {
    fontSize: 12,
    color: Colors.muted,
    lineHeight: 17,
  },
  sectionHeader: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.ink,
    marginBottom: 12,
  },
  endpointList: {
    gap: 10,
    marginBottom: 20,
  },
  endpointItem: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  endpointTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  methodBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  methodText: {
    fontSize: 10,
    fontWeight: '800',
  },
  endpointPath: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.ink,
    fontFamily: 'monospace',
  },
  endpointDesc: {
    fontSize: 11,
    color: Colors.muted,
    marginVertical: 4,
  },
  endpointBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#F5F2EF',
  },
  endpointRole: {
    fontSize: 10,
    color: Colors.muted,
    fontWeight: '600',
  },
  endpointStatus: {
    fontSize: 10,
    fontWeight: '700',
  },
});
