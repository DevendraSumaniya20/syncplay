import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../components/ui/Button';
import { Screen } from '../../components/ui/Screen';
import { useAuthStore } from '../../store/auth';
import { color, font, space } from '../../theme';
import { TAB_ROUTES } from '../../app/navigation/routes';
import type { TabScreenProps } from '../../app/navigation/types';

type Props = TabScreenProps<typeof TAB_ROUTES.home>;

export function HomeScreen({ navigation }: Props): React.JSX.Element {
  const user = useAuthStore(state => state.user);

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Signed in</Text>
        <Text style={styles.name}>{user?.name ?? ''}</Text>
      </View>

      <View style={styles.body}>
        <Text style={styles.headline}>Start a room, or step into one.</Text>
        <Text style={styles.sub}>
          Everyone in a room hears the same track at the same second. The host runs the transport.
        </Text>
      </View>

      {/*
        These two buttons are also tabs. Keeping them here is not duplication:
        the tab bar is how you switch tasks, and this is how the empty-handed
        first launch tells you what the app is for.
      */}
      <View style={styles.actions}>
        <Button label="Create a room" onPress={() => navigation.navigate(TAB_ROUTES.create)} />
        <Button
          label="Join with a code"
          variant="secondary"
          onPress={() => navigation.navigate(TAB_ROUTES.join)}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingVertical: space.lg },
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
});
