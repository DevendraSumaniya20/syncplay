import React, { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Screen } from '../../components/ui/Screen';
import { TextField } from '../../components/ui/TextField';
import { errorMessage } from '../../services/api/client';
import { useAuthStore } from '../../store/auth';
import { color, font, space } from '../../theme';
import { AUTH_ROUTES } from '../../app/navigation/routes';
import type { AuthStackParamList } from '../../app/navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignIn'>;

export function SignInScreen({ navigation }: Props): React.JSX.Element {
  const signIn = useAuthStore(state => state.signIn);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (): Promise<void> => {
    setError(null);
    setBusy(true);
    try {
      await signIn(email.trim(), password);
    } catch (err) {
      setError(errorMessage(err, 'Could not sign in'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}>
        <View style={styles.masthead}>
          <Text style={styles.eyebrow}>Same song · same second</Text>
          <Text style={styles.wordmark}>SyncPlay</Text>
        </View>

        {error ? <Banner message={error} /> : null}

        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          placeholder="you@example.com"
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="password"
          placeholder="••••••••"
        />

        <Button label="Sign in" onPress={submit} loading={busy} />

        <Pressable style={styles.altAction} onPress={() => navigation.navigate(AUTH_ROUTES.signUp)}>
          <Text style={styles.altText}>No account yet? Create one</Text>
        </Pressable>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, justifyContent: 'center' },
  masthead: { marginBottom: space.xxl },
  eyebrow: {
    fontFamily: font.mono,
    fontSize: 11,
    letterSpacing: 2.4,
    textTransform: 'uppercase',
    color: color.amber,
    marginBottom: space.sm,
  },
  wordmark: {
    fontFamily: font.sansMedium,
    fontSize: 44,
    fontWeight: '700',
    letterSpacing: -1.6,
    color: color.bone,
  },
  altAction: { marginTop: space.lg, alignItems: 'center', paddingVertical: space.sm },
  altText: { fontFamily: font.sans, fontSize: 14, color: color.boneDim },
});
