import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';

import AuthScreen from './src/screens/AuthScreen';
import HomeScreen from './src/screens/HomeScreen';
import AdminScreen from './src/screens/AdminScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import {
  getMyProfile,
  logout,
  type ChildProfile,
  type UserProfile,
} from './src/api';
import { saveVoiceLanguage } from './src/services/voiceService';

function AppContent() {
  const [authUser, setAuthUser] = useState<UserProfile | null>(null);
  const [authChild, setAuthChild] = useState<ChildProfile | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    if (authUser?.role === 'user') {
      saveVoiceLanguage(authUser.preferredLanguage);
    }
  }, [authUser]);

  useEffect(() => {
    let active = true;

    getMyProfile()
      .then(profile => {
        if (active) {
          setAuthUser(profile.user);
          setAuthChild(profile.child);
        }
      })
      .catch(() => {
        // No valid saved session: show the login screen.
      })
      .finally(() => {
        if (active) {
          setCheckingAuth(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      // Ignore logout errors
    }
    setAuthUser(null);
    setAuthChild(null);
  };

  const handleUserUpdated = (updatedUser: UserProfile) => {
    setAuthUser(updatedUser);
    setAuthChild((currentChild) =>
      currentChild
        ? { ...currentChild, preferredLanguage: updatedUser.preferredLanguage }
        : currentChild,
    );
  };

  if (checkingAuth) {
    return (
      <SafeAreaView style={styles.loadingScreen} edges={['top', 'bottom', 'left', 'right']}>
        <StatusBar barStyle="dark-content" />
        <ActivityIndicator size="large" color="#FF806D" />
        <Text style={styles.loadingText}>
          Getting BrailleSense ready...
        </Text>
      </SafeAreaView>
    );
  }

  if (!authUser) {
    return (
      <AuthScreen
        onAuthenticated={(user, child) => {
          setAuthUser(user);
          setAuthChild(child);
        }}
      />
    );
  }

  // 1. Admin Interface
  if (authUser.role === 'admin') {
    return (
      <AdminScreen
        user={authUser}
        onLogout={handleLogout}
      />
    );
  }

  // 2. User / Parent Interface
  if (authUser.role === 'user') {
    if (!authUser.onboardingCompleted) {
      return (
        <OnboardingScreen
          user={authUser}
          childName={authChild?.name}
          onComplete={handleUserUpdated}
        />
      );
    }

    return (
      <HomeScreen
        user={authUser}
        child={authChild}
        onUserUpdated={handleUserUpdated}
        onLogout={handleLogout}
      />
    );
  }

  // 3. Fallback for missing or unknown roles: Safely restrict access
  return (
    <SafeAreaView style={styles.unknownRoleScreen} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.unknownRoleCard}>
        <Text style={styles.unknownRoleIcon}>⚠️</Text>
        <Text style={styles.unknownRoleTitle}>Unrecognized Account Role</Text>
        <Text style={styles.unknownRoleDesc}>
          Your account role could not be verified. For security reasons, access to
          application features has been restricted. Please log out and sign in again.
        </Text>
        <Pressable style={styles.unknownRoleLogoutBtn} onPress={handleLogout}>
          <Text style={styles.unknownRoleLogoutText}>Log Out & Return to Sign In</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppContent />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    backgroundColor: '#FFF9F1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#30334A',
  },
  unknownRoleScreen: {
    flex: 1,
    backgroundColor: '#FFF9F1',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  unknownRoleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F0E8DF',
    maxWidth: 400,
  },
  unknownRoleIcon: {
    fontSize: 44,
    marginBottom: 12,
  },
  unknownRoleTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#30334A',
    marginBottom: 8,
    textAlign: 'center',
  },
  unknownRoleDesc: {
    fontSize: 13,
    color: '#85879A',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },
  unknownRoleLogoutBtn: {
    backgroundColor: '#FF806D',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  unknownRoleLogoutText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
