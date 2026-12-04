import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { login, registerParent } from '../api';
import type { ChildProfile, UserProfile } from '../api';
import type { PreferredLanguage } from '../types';

type AuthScreenProps = {
  onAuthenticated: (
    user: UserProfile,
    child: ChildProfile | null,
  ) => void;
};

export default function AuthScreen({
  onAuthenticated,
}: AuthScreenProps) {
  const [isRegistering, setIsRegistering] = useState(false);
  const [parentName, setParentName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [childName, setChildName] = useState('');
  const [childAge, setChildAge] = useState('8');
  const [language, setLanguage] = useState<PreferredLanguage>('English');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [keyboardPadding, setKeyboardPadding] = useState(0);

  // Track root layout height so Android edge-to-edge gets exact IME padding without double-padding
  const layoutBoundsRef = useRef({
    width: 0,
    unshrunkHeight: 0,
    currentHeight: 0,
  });

  // Refs for sequential keyboard focus
  const childNameRef = useRef<any>(null);
  const childAgeRef = useRef<any>(null);
  const emailRef = useRef<any>(null);
  const passwordRef = useRef<any>(null);

  useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }

    const showSubscription = Keyboard.addListener('keyboardDidShow', (event) => {
      const imeHeight = event.endCoordinates?.height ?? 0;
      const { unshrunkHeight, currentHeight } = layoutBoundsRef.current;
      const alreadyShrank =
        unshrunkHeight > 0 && currentHeight > 0
          ? Math.max(0, unshrunkHeight - currentHeight)
          : 0;
      setKeyboardPadding(Math.max(0, imeHeight - alreadyShrank));
    });

    const hideSubscription = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardPadding(0);
      layoutBoundsRef.current.unshrunkHeight =
        layoutBoundsRef.current.currentHeight;
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  const handleRootLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    const prev = layoutBoundsRef.current;

    if (prev.width !== width) {
      layoutBoundsRef.current = {
        width,
        unshrunkHeight: height,
        currentHeight: height,
      };
      return;
    }

    layoutBoundsRef.current.currentHeight = height;
    if (height > prev.unshrunkHeight) {
      layoutBoundsRef.current.unshrunkHeight = height;
    }
  };

  const handleSubmit = async () => {
    setError('');
    setNotice('');

    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }

    if (isRegistering) {
      const age = Number(childAge);

      if (!parentName.trim() || !childName.trim()) {
        setError('Please enter both parent and child names.');
        return;
      }

      if (
        !Number.isInteger(age) ||
        age < 1 ||
        age > 18
      ) {
        setError('Child age must be between 1 and 18.');
        return;
      }

      if (password.length < 8) {
        setError('Password must contain at least 8 characters.');
        return;
      }
    }

    Keyboard.dismiss();
    setBusy(true);

    try {
      if (isRegistering) {
        const result = await registerParent({
          parentName: parentName.trim(),
          email: email.trim().toLowerCase(),
          password,
          childName: childName.trim(),
          childAge: Number(childAge),
          preferredLanguage: language,
        });

        setIsRegistering(false);
        setPassword('');
        setNotice(
          result.message + ' Please log in with your new account.',
        );
      } else {
        const result = await login(
          email.trim().toLowerCase(),
          password,
        );

        onAuthenticated(result.user, result.child);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to connect. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView
      style={styles.safe}
      edges={['top', 'bottom', 'left', 'right']}
      onLayout={handleRootLayout}
    >
      <StatusBar barStyle="dark-content" />

      <KeyboardAvoidingView
        style={[
          styles.flex,
          Platform.OS === 'android' && keyboardPadding > 0
            ? { paddingBottom: keyboardPadding }
            : null,
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.contentConstrained}>
            <View style={styles.brandRow}>
              <View style={styles.brandIcon}>
                <Text style={styles.brandDots}>⠿</Text>
              </View>
              <View style={styles.brandTextWrap}>
                <Text style={styles.brandTitle}>BrailleSense</Text>
                <Text style={styles.brandSubtitle}>
                  Learn by touch, grow with confidence
                </Text>
              </View>
            </View>

            <View style={styles.illustration}>
              <Text style={styles.illustrationEmoji}>🌟</Text>
              <View style={styles.dotRow}>
                {[1, 2, 3, 4, 5, 6].map((dot) => (
                  <View key={dot} style={styles.brailleDot} />
                ))}
              </View>
              <Text style={styles.illustrationText}>
                Every dot opens a new world!
              </Text>
            </View>

            <View style={styles.formCard}>
              <Text style={styles.heading}>
                {isRegistering ? 'Create your account' : 'Welcome back!'}
              </Text>

              <Text style={styles.description}>
                {isRegistering
                  ? 'Set up a learning space for your child.'
                  : 'Sign in to continue your Braille journey.'}
              </Text>

              {isRegistering && (
                <>
                  <Text style={styles.label}>Parent name</Text>
                  <TextInput
                    style={styles.input}
                    value={parentName}
                    onChangeText={setParentName}
                    placeholder="Enter parent name"
                    placeholderTextColor="#9999A8"
                    autoCapitalize="words"
                    returnKeyType="next"
                    onSubmitEditing={() => childNameRef.current?.focus()}
                    blurOnSubmit={false}
                    editable={!busy}
                  />

                  <Text style={styles.label}>Child name</Text>
                  <TextInput
                    ref={childNameRef}
                    style={styles.input}
                    value={childName}
                    onChangeText={setChildName}
                    placeholder="Enter child's name"
                    placeholderTextColor="#9999A8"
                    autoCapitalize="words"
                    returnKeyType="next"
                    onSubmitEditing={() => childAgeRef.current?.focus()}
                    blurOnSubmit={false}
                    editable={!busy}
                  />

                  <Text style={styles.label}>Child age</Text>
                  <TextInput
                    ref={childAgeRef}
                    style={styles.input}
                    value={childAge}
                    onChangeText={setChildAge}
                    placeholder="Age (1–18)"
                    placeholderTextColor="#9999A8"
                    keyboardType="number-pad"
                    returnKeyType="next"
                    onSubmitEditing={() => emailRef.current?.focus()}
                    blurOnSubmit={false}
                    editable={!busy}
                  />

                  <Text style={styles.label}>Learning language</Text>
                  <View style={styles.languageRow}>
                    {(['English', 'Hindi', 'Marathi'] as const).map((item) => (
                      <Pressable
                        key={item}
                        onPress={() => setLanguage(item)}
                        disabled={busy}
                        style={[
                          styles.languageButton,
                          language === item &&
                            styles.languageButtonSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.languageText,
                            language === item &&
                              styles.languageTextSelected,
                          ]}
                        >
                          {item}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              )}

              <Text style={styles.label}>Email address</Text>
              <TextInput
                ref={emailRef}
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor="#9999A8"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                blurOnSubmit={false}
                editable={!busy}
              />

              <Text style={styles.label}>Password</Text>
              <TextInput
                ref={passwordRef}
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder={
                  isRegistering
                    ? 'At least 8 characters'
                    : 'Enter your password'
                }
                placeholderTextColor="#9999A8"
                secureTextEntry
                autoCapitalize="none"
                returnKeyType="done"
                onSubmitEditing={handleSubmit}
                editable={!busy}
              />

              {!!error && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}

              {!!notice && (
                <View style={styles.noticeBox}>
                  <Text style={styles.noticeText}>{notice}</Text>
                </View>
              )}

              <Pressable
                style={[
                  styles.submitButton,
                  busy && styles.disabledButton,
                ]}
                onPress={handleSubmit}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitText}>
                    {isRegistering ? 'Create account' : 'Log in'}
                  </Text>
                )}
              </Pressable>

              <View style={styles.switchRow}>
                <Text style={styles.switchText}>
                  {isRegistering
                    ? 'Already have an account? '
                    : "Don't have an account? "}
                </Text>

                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    setIsRegistering(!isRegistering);
                    setError('');
                    setNotice('');
                  }}
                  disabled={busy}
                >
                  <Text style={styles.switchLink}>
                    {isRegistering ? 'Log in' : 'Register'}
                  </Text>
                </Pressable>
              </View>
            </View>

            <Text style={styles.footer}>
              A brighter learning journey, one dot at a time.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#FFF9F1',
  },
  flex: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 36,
  },
  contentConstrained: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
  },
  brandIcon: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: '#FFE1D9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandDots: {
    fontSize: 28,
    color: '#FF806D',
  },
  brandTextWrap: {
    flex: 1,
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#30334A',
  },
  brandSubtitle: {
    fontSize: 12,
    color: '#85879A',
    marginTop: 2,
  },
  illustration: {
    alignItems: 'center',
    backgroundColor: '#E9E2FF',
    borderRadius: 22,
    paddingVertical: 16,
    marginBottom: 20,
  },
  illustrationEmoji: {
    fontSize: 42,
  },
  dotRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
    marginBottom: 8,
  },
  brailleDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#7865C8',
  },
  illustrationText: {
    color: '#51458B',
    fontWeight: '600',
    fontSize: 13,
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: '#F0E8DF',
  },
  heading: {
    fontSize: 24,
    fontWeight: '800',
    color: '#30334A',
  },
  description: {
    fontSize: 13,
    color: '#85879A',
    lineHeight: 18,
    marginTop: 6,
    marginBottom: 18,
  },
  label: {
    color: '#30334A',
    fontWeight: '700',
    fontSize: 13,
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#E7E3E0',
    borderRadius: 12,
    paddingHorizontal: 14,
    color: '#30334A',
    backgroundColor: '#FFFCF9',
    fontSize: 15,
  },
  languageRow: {
    flexDirection: 'row',
    gap: 10,
  },
  languageButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: '#F5F3FA',
    borderWidth: 1,
    borderColor: '#E7E3F4',
  },
  languageButtonSelected: {
    backgroundColor: '#E9E2FF',
    borderColor: '#7865C8',
  },
  languageText: {
    color: '#85879A',
    fontWeight: '600',
    fontSize: 13,
  },
  languageTextSelected: {
    color: '#51458B',
    fontWeight: '700',
  },
  errorBox: {
    marginTop: 14,
    padding: 10,
    backgroundColor: '#FFF0ED',
    borderRadius: 10,
  },
  errorText: {
    color: '#B64135',
    fontSize: 12,
    lineHeight: 17,
  },
  noticeBox: {
    marginTop: 14,
    padding: 10,
    backgroundColor: '#DDF5E9',
    borderRadius: 10,
  },
  noticeText: {
    color: '#267553',
    fontSize: 12,
    lineHeight: 17,
  },
  submitButton: {
    minHeight: 50,
    marginTop: 20,
    borderRadius: 14,
    backgroundColor: '#FF806D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledButton: {
    opacity: 0.65,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  switchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
  },
  switchText: {
    color: '#85879A',
    fontSize: 12,
  },
  switchLink: {
    color: '#7865C8',
    fontWeight: '800',
    fontSize: 12,
  },
  footer: {
    textAlign: 'center',
    marginTop: 20,
    color: '#85879A',
    fontSize: 11,
  },
});
