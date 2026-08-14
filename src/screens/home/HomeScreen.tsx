import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Screen } from '../../components/ui/Screen';
import { useAuthStore } from '../../store/auth';
import { color, radius, space, type } from '../../theme';
import { APP_ROUTES, TAB_ROUTES } from '../../app/navigation/routes';
import type { TabScreenProps } from '../../app/navigation/types';

type Props = TabScreenProps<typeof TAB_ROUTES.home>;

export function HomeScreen({ navigation }: Props): React.JSX.Element {
  const user = useAuthStore(state => state.user);

  return (
    <Screen inTabs>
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
        Two strips rather than a card grid. The choice here is binary, and a grid
        would imply browsing that does not exist — there is nothing to look
        through, only two ways in.
      */}
      <View style={styles.strips}>
        <Strip
          title="Create a room"
          detail="You run the transport"
          onPress={() => navigation.navigate(TAB_ROUTES.create)}
        />
        <Strip
          title="Join with a code"
          detail="Six characters from whoever invited you"
          onPress={() => navigation.navigate(TAB_ROUTES.join)}
        />

        {/* Not a tab: something you look up occasionally, not somewhere you live. */}
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate(APP_ROUTES.recent)}
          style={({ pressed }) => [styles.recentLink, pressed && styles.pressed]}>
          <Text style={styles.recentLabel}>Recent rooms</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

function Strip({
  title,
  detail,
  onPress,
}: {
  title: string;
  detail: string;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      onPress={onPress}
      style={({ pressed }) => [styles.strip, pressed && styles.pressed]}>
      <View style={styles.stripText}>
        <Text style={styles.stripTitle}>{title}</Text>
        <Text style={styles.stripDetail}>{detail}</Text>
      </View>
      <Text style={styles.chevron}>→</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { paddingVertical: space.lg },
  eyebrow: { ...type.label, fontSize: 10, letterSpacing: 1.8, color: color.boneFaint },
  name: { ...type.title, marginTop: space.xs, color: color.bone },

  body: { flex: 1, justifyContent: 'center' },
  headline: { ...type.display, color: color.bone },
  sub: { ...type.body, marginTop: space.md, color: color.boneDim, maxWidth: 320 },

  strips: { gap: space.sm, paddingBottom: space.lg },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    paddingRight: space.md,
    paddingLeft: space.md,
    borderRadius: radius.md,
    backgroundColor: color.panelRaised,
    // The cool edge: stepping into a room is joining something shared.
    borderLeftWidth: 3,
    borderLeftColor: color.room,
  },
  stripText: { flex: 1, gap: 2 },
  stripTitle: { ...type.label, fontSize: 12, color: color.bone },
  stripDetail: { ...type.body, fontSize: 13, color: color.boneDim },
  chevron: { ...type.body, fontSize: 18, color: color.boneFaint },
  recentLink: { alignItems: 'center', paddingVertical: space.md },
  recentLabel: { ...type.label, color: color.boneDim },
  pressed: { opacity: 0.7 },
});
