import React, { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text } from 'react-native';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Screen } from '../../components/ui/Screen';
import { TextField } from '../../components/ui/TextField';
import { errorMessage } from '../../services/api/client';
import { useAuthStore } from '../../store/auth';
import { color, space, type } from '../../theme';
import type { AuthStackParamList } from '../../app/navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignUp'>;

export function SignUpScreen({ navigation }: Props): React.JSX.Element {
  const signUp = useAuthStore(state => state.signUp);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (): Promise<void> => {
    setError(null);
    setBusy(true);
    try {
      await signUp(name.trim(), email.trim(), password);
    } catch (err) {
      setError(errorMessage(err, 'Could not create your account'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}>
        <Text style={styles.title}>Create account</Text>

        {error ? <Banner message={error} /> : null}

        <TextField
          label="Name"
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          placeholder="What your friends call you"
        />
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="you@example.com"
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="At least 8 characters"
          hint="8 characters minimum"
        />

        <Button label="Create account" onPress={submit} loading={busy} />

        <Pressable style={styles.altAction} onPress={() => navigation.goBack()}>
          <Text style={styles.altText}>Already have an account? Sign in</Text>
        </Pressable>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, justifyContent: 'center' },
  title: {
    fontFamily: type.display.fontFamily,
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -1,
    color: color.bone,
    marginBottom: space.xl,
  },
  altAction: { marginTop: space.lg, alignItems: 'center', paddingVertical: space.sm },
  altText: { fontFamily: type.body.fontFamily, fontSize: 14, color: color.boneDim },
});
