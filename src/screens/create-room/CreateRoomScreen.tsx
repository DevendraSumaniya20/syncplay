import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Screen } from '../../components/ui/Screen';
import { TextField } from '../../components/ui/TextField';
import { errorMessage } from '../../services/api/client';
import { createRoom } from '../../services/api/rooms';
import { color, label as labelStyle, radius, space, type } from '../../theme';
import { APP_ROUTES, TAB_ROUTES } from '../../app/navigation/routes';
import type { TabScreenProps } from '../../app/navigation/types';

type Props = TabScreenProps<typeof TAB_ROUTES.create>;

export function CreateRoomScreen({ navigation }: Props): React.JSX.Element {
  const [name, setName] = useState('');
  const [isPrivate, setIsPrivate] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (): Promise<void> => {
    setError(null);
    setBusy(true);
    try {
      const room = await createRoom(name.trim() || 'Listening room', isPrivate, 10);
      // The tab stays behind the room, so clear it: coming back should offer a
      // new room, not the name of one already made.
      setName('');
      setBusy(false);
      navigation.navigate(APP_ROUTES.room, { code: room.code });
    } catch (err) {
      setError(errorMessage(err, 'Could not create the room'));
      setBusy(false);
    }
  };

  return (
    <Screen inTabs>
      <Text style={styles.title}>New room</Text>

      {error ? <Banner message={error} /> : null}

      <TextField
        label="Room name"
        value={name}
        onChangeText={setName}
        placeholder="Friday Music"
        maxLength={60}
      />

      <Text style={styles.label}>Who can join</Text>
      <View style={styles.choices}>
        <Choice
          title="Private"
          detail="Only people with the code"
          selected={isPrivate}
          onPress={() => setIsPrivate(true)}
        />
        <Choice
          title="Public"
          detail="Anyone with the code, listed later"
          selected={!isPrivate}
          onPress={() => setIsPrivate(false)}
        />
      </View>

      <View style={styles.spacer} />
      <Button label="Create room" onPress={submit} loading={busy} />
    </Screen>
  );
}

interface ChoiceProps {
  title: string;
  detail: string;
  selected: boolean;
  onPress: () => void;
}

function Choice({ title, detail, selected, onPress }: ChoiceProps): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.choice, selected && styles.choiceSelected]}>
      <View style={[styles.radio, selected && styles.radioSelected]} />
      <View style={styles.choiceText}>
        <Text style={styles.choiceTitle}>{title}</Text>
        <Text style={styles.choiceDetail}>{detail}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: type.display.fontFamily,
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -1,
    color: color.bone,
    paddingVertical: space.lg,
  },
  label: { ...labelStyle, marginBottom: space.sm },
  choices: { gap: space.sm },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.panel,
  },
  choiceSelected: { borderColor: color.you },
  radio: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: color.boneFaint,
  },
  radioSelected: { borderColor: color.you, backgroundColor: color.you },
  choiceText: { flex: 1 },
  choiceTitle: { fontFamily: type.display.fontFamily, fontSize: 15, fontWeight: '600', color: color.bone },
  choiceDetail: { marginTop: 2, fontFamily: type.body.fontFamily, fontSize: 13, color: color.boneDim },
  spacer: { flex: 1 },
});
