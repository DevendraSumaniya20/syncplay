import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Screen } from '../../components/ui/Screen';
import { color, radius, space, type } from '../../theme';
import { APP_ROUTES, TAB_ROUTES } from '../../app/navigation/routes';
import type { TabScreenProps } from '../../app/navigation/types';

type Props = TabScreenProps<typeof TAB_ROUTES.join>;

const LENGTH = 6;

export function JoinRoomScreen({ navigation }: Props): React.JSX.Element {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  const submit = (): void => {
    const normalized = code.trim().toUpperCase();
    if (normalized.length !== LENGTH) {
      setError("Enter all six characters of the host's room code.");
      return;
    }
    setError(null);
    setCode('');
    navigation.navigate(APP_ROUTES.room, { code: normalized });
  };

  return (
    <Screen inTabs>
      <Text style={styles.title}>Enter the code</Text>
      <Text style={styles.sub}>
        Ask the host — it is at the top of their room screen, under the name.
      </Text>

      {error ? <Banner message={error} /> : null}

      {/*
        A room code is read aloud down a phone call, so it is set the way it is
        spoken: one box per character, monospaced, unambiguous. The real input
        sits invisibly behind the boxes — one field to manage, one caret, and
        the system keyboard behaves normally.
      */}
      <Pressable
        accessibilityRole="none"
        onPress={() => input.current?.focus()}
        style={styles.boxes}>
        {Array.from({ length: LENGTH }).map((_, index) => {
          const character = code[index] ?? '';
          const isCursor = focused && index === code.length;

          return (
            <View
              key={index}
              style={[
                styles.box,
                character !== '' && styles.boxFilled,
                isCursor && styles.boxCursor,
              ]}>
              <Text style={styles.boxChar}>{character}</Text>
            </View>
          );
        })}
      </Pressable>

      <TextInput
        ref={input}
        accessibilityLabel="Room code, six characters"
        value={code}
        onChangeText={value => setCode(value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoCapitalize="characters"
        autoCorrect={false}
        autoFocus
        maxLength={LENGTH}
        returnKeyType="go"
        onSubmitEditing={submit}
        style={styles.hiddenInput}
        caretHidden
      />

      <View style={styles.action}>
        <Button label="Join room" onPress={submit} disabled={code.length !== LENGTH} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...type.display, paddingTop: space.lg, color: color.bone },
  sub: {
    ...type.body,
    marginTop: space.sm,
    marginBottom: space.xl,
    color: color.boneDim,
    maxWidth: 320,
  },

  boxes: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  box: {
    flex: 1,
    aspectRatio: 0.78,
    maxHeight: 68,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.panelRaised,
  },
  boxFilled: { borderColor: color.you },
  boxCursor: { borderColor: color.boneDim },
  boxChar: { ...type.code, letterSpacing: 0, color: color.bone },

  // Off-screen rather than display:none, which would stop it taking focus.
  hiddenInput: { position: 'absolute', opacity: 0, height: 1, width: 1 },

  action: { paddingTop: space.xl },
});
