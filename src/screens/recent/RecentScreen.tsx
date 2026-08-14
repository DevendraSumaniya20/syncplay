import React, { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Screen } from '../../components/ui/Screen';
import { clearRecentRooms, loadRecentRooms, type RecentRoom } from '../../services/storage';
import { color, radius, space, type } from '../../theme';
import { APP_ROUTES } from '../../app/navigation/routes';
import type { AppScreenProps } from '../../app/navigation/types';

type Props = AppScreenProps<'Recent'>;

/**
 * Rooms this device has been in. The server keeps no history — a room is a
 * moment, not a library — so this list is local, and says so when it is empty.
 */
export function RecentScreen({ navigation }: Props): React.JSX.Element {
  const [rooms, setRooms] = useState<RecentRoom[]>([]);

  // Re-read on focus rather than on mount: leaving a room and tapping this tab
  // should show that room at the top, not the list as it was at launch.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void loadRecentRooms().then(next => {
        if (!cancelled) setRooms(next);
      });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const forget = useCallback(async () => {
    await clearRecentRooms();
    setRooms([]);
  }, []);

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => navigation.goBack()}
            hitSlop={12}>
            <Text style={styles.back}>‹</Text>
          </Pressable>
          <View>
            <Text style={styles.eyebrow}>On this device</Text>
            <Text style={styles.title}>Recent rooms</Text>
          </View>
        </View>

        {rooms.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear recent rooms"
            hitSlop={10}
            onPress={() => void forget()}
            style={({ pressed }) => pressed && styles.pressed}>
            <Text style={styles.clear}>Clear</Text>
          </Pressable>
        ) : null}
      </View>

      <FlatList
        data={rooms}
        keyExtractor={item => item.code}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={rooms.length === 0 ? styles.emptyWrap : styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No rooms yet</Text>
            <Text style={styles.emptyBody}>
              Rooms you join show up here, so you can step back into one without asking for the
              code again.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Rejoin ${item.name}, room ${item.code}`}
            onPress={() =>
              navigation.navigate(APP_ROUTES.room, { code: item.code })
            }
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <View style={styles.rowText}>
              <Text style={styles.roomName} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={styles.meta}>
                {item.code} · {relativeTime(item.visitedAt)}
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        )}
      />
    </Screen>
  );
}

/** Coarse on purpose: the exact minute a room was joined is not information. */
function relativeTime(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'yesterday' : `${days}d ago`;
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: space.lg,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  back: { fontFamily: type.body.fontFamily, fontSize: 32, lineHeight: 34, color: color.bone },
  eyebrow: {
    fontFamily: type.timecode.fontFamily,
    fontSize: 10,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
    color: color.boneFaint,
  },
  title: {
    marginTop: space.xs,
    fontFamily: type.display.fontFamily,
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.6,
    color: color.bone,
  },
  clear: {
    fontFamily: type.timecode.fontFamily,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: color.boneDim,
  },

  list: { gap: space.sm, paddingBottom: space.xl },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: color.panel,
    borderWidth: 1,
    borderColor: color.line,
  },
  rowText: { flex: 1, gap: space.xs },
  roomName: {
    fontFamily: type.display.fontFamily,
    fontSize: 16,
    fontWeight: '600',
    color: color.bone,
  },
  meta: {
    fontFamily: type.timecode.fontFamily,
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: color.boneFaint,
  },
  chevron: { fontFamily: type.body.fontFamily, fontSize: 22, color: color.boneFaint },

  emptyWrap: { flexGrow: 1, justifyContent: 'center' },
  empty: { gap: space.sm, paddingBottom: space.xxl },
  emptyTitle: {
    fontFamily: type.display.fontFamily,
    fontSize: 20,
    fontWeight: '600',
    color: color.bone,
  },
  emptyBody: {
    fontFamily: type.body.fontFamily,
    fontSize: 15,
    lineHeight: 22,
    color: color.boneDim,
    maxWidth: 320,
  },
  pressed: { opacity: 0.6 },
});
