import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../components/ui/Button';
import { Screen } from '../../components/ui/Screen';
import { useAuthStore } from '../../store/auth';
import { color, font, space } from '../../theme';
import type { RootStackParamList } from '../../app/navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

export function HomeScreen({ navigation }: Props): React.JSX.Element {
  const user = useAuthStore(state => state.user);
  const signOut = useAuthStore(state => state.signOut);

  return (
    <Screen>
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>Signed in</Text>
          <Text style={styles.name}>{user?.name ?? ''}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => void signOut()}
          hitSlop={10}
          style={({ pressed }) => pressed && styles.pressed}>
          <Text style={styles.signOut}>Sign out</Text>
        </Pressable>
      </View>

      <View style={styles.body}>
        <Text style={styles.headline}>Start a room, or step into one.</Text>
        <Text style={styles.sub}>
          Everyone in a room hears the same track at the same second. The host runs the transport.
        </Text>
      </View>

      <View style={styles.actions}>
        <Button label="Create a room" onPress={() => navigation.navigate('CreateRoom')} />
        <Button
          label="Join with a code"
          variant="secondary"
          onPress={() => navigation.navigate('JoinRoom')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingVertical: space.lg,
  },
  eyebrow: {
    fontFamily: font.mono,
    fontSize: 10,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
    color: color.boneFaint,
  },
  name: {
    marginTop: space.xs,
    fontFamily: font.sansMedium,
    fontSize: 18,
    fontWeight: '600',
    color: color.bone,
  },
  signOut: {
    fontFamily: font.mono,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: color.boneDim,
  },
  body: { flex: 1, justifyContent: 'center' },
  headline: {
    fontFamily: font.sansMedium,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '700',
    letterSpacing: -1.2,
    color: color.bone,
  },
  sub: {
    marginTop: space.md,
    fontFamily: font.sans,
    fontSize: 15,
    lineHeight: 22,
    color: color.boneDim,
    maxWidth: 320,
  },
  actions: { gap: space.md, paddingBottom: space.lg },
  pressed: { opacity: 0.6 },
});
