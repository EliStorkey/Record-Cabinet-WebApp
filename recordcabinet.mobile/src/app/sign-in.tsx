import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KeyboardView, useBottomInset } from '@/components/keyboard-view';
import { Button, ErrorNote, Field, Txt } from '@/components/ui';
import { Vinyl } from '@/components/vinyl';
import { auth } from '@/lib/api';
import { useSession } from '@/lib/session';
import { colors } from '@/lib/theme';

export default function SignIn() {
  const { setUser } = useSession();
  const insets = useSafeAreaInsets();
  const bottom = useBottomInset();
  const [registering, setRegistering] = useState(false);
  const [userName, setUserName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!userName.trim() || !password || (registering && !email.trim())) {
      setError('Please fill in every field.');
      return;
    }
    if (registering && (password.length < 8 || !/\d/.test(password))) {
      setError('Your password needs at least 8 characters, including a number.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      setUser(
        registering
          ? await auth.register({
              userName: userName.trim(),
              displayName: displayName.trim(),
              email: email.trim(),
              password,
            })
          : await auth.signIn(userName.trim(), password),
      );
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <KeyboardView>
      <LinearGradient colors={['#5a2412', colors.canvas]} style={styles.glow} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 24, paddingBottom: bottom + 24 },
        ]}
      >
        <View style={styles.brand}>
          <Vinyl size={registering ? 84 : 148} cover={null} />
          <Txt variant="hero" style={{ fontSize: 36, lineHeight: 37, textAlign: 'center' }}>
            RECORD{'\n'}
            <Txt variant="hero" color={colors.accentBright} style={{ fontSize: 36, lineHeight: 37 }}>
              CABINET.
            </Txt>
          </Txt>
        </View>

        <View style={{ gap: 16 }}>
          {!!error && <ErrorNote message={error} />}
          <Field
            label={registering ? 'Username' : 'Username or email'}
            value={userName}
            onChangeText={setUserName}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
          />
          {registering && (
            <>
              <Field
                label="Display name (optional)"
                value={displayName}
                onChangeText={setDisplayName}
                autoComplete="name"
              />
              <Field
                label="Email"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
              />
            </>
          )}
          <Field
            label="Password"
            placeholder={registering ? 'At least 8 characters, with a number' : undefined}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete={registering ? 'new-password' : 'current-password'}
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          <Button
            label={registering ? 'Create account' : 'Sign in'}
            busy={busy}
            onPress={submit}
            style={{ marginTop: 6 }}
          />
          <Pressable
            accessibilityRole="button"
            style={styles.switch}
            onPress={() => {
              setRegistering(!registering);
              setError('');
            }}
          >
            <Txt color={colors.textSecondary}>
              {registering ? 'Already have an account? ' : 'New collector? '}
              <Txt variant="strong">{registering ? 'Sign in' : 'Create an account'}</Txt>
            </Txt>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardView>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: 380 },
  content: { flexGrow: 1, justifyContent: 'center', gap: 36, paddingHorizontal: 24 },
  brand: { alignItems: 'center', gap: 22 },
  switch: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
