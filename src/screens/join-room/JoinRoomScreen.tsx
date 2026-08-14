import React, { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StyleSheet, Text } from 'react-native';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Screen } from '../../components/ui/Screen';
import { TextField } from '../../components/ui/TextField';
import { color, font, space } from '../../theme';
import type { RootStackParamList } from '../../app/navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'JoinRoom'>;

export function JoinRoomScreen({ navigation }: Props): React.JSX.Element {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = (): void => {
    const normalized = code.trim().toUpperCase();
    if (normalized.length !== 6) {
      setError("Enter all six characters of the host's room code.");
      return;
    }
    setError(null);
    navigation.replace('Room', { code: normalized });
  };

  return (
    <Screen>
      <Text style={styles.title}>Join a room</Text>
      <Text style={styles.sub}>The code is at the top of the host's room screen.</Text>

      {error ? <Banner message={error} /> : null}

      <TextField
        label="Room code"
        mono
        value={code}
        onChangeText={value => setCode(value.toUpperCase())}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={6}
        placeholder="——————"
        returnKeyType="go"
        onSubmitEditing={submit}
      />

      <Button label="Join room" onPress={submit} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: font.sansMedium,
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -1,
    color: color.bone,
    paddingTop: space.lg,
  },
  sub: {
    marginTop: space.sm,
    marginBottom: space.xl,
    fontFamily: font.sans,
    fontSize: 15,
    color: color.boneDim,
  },
});
