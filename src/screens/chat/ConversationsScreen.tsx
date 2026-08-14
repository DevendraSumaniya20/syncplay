import React, { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar } from '../../components/ui/Avatar';
import { Banner } from '../../components/ui/Banner';
import { Screen } from '../../components/ui/Screen';
import { errorMessage } from '../../services/api/client';
import * as messagesApi from '../../services/api/messages';
import { getSocket } from '../../services/socket/socket';
import { useAuthStore } from '../../store/auth';
import { color, radius, space, type } from '../../theme';
import { APP_ROUTES, TAB_ROUTES } from '../../app/navigation/routes';
import type { TabScreenProps } from '../../app/navigation/types';
import type { Conversation, DirectMessage } from '../../types/api';

type Props = TabScreenProps<typeof TAB_ROUTES.messages>;

/**
 * Every thread, newest first. Threads only exist with friends, so this list is
 * also the honest answer to "who can I talk to" — there is no way to arrive at
 * a conversation with someone who has not agreed to have one.
 */
export function ConversationsScreen({ navigation }: Props): React.JSX.Element {
  const me = useAuthStore(state => state.user);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setConversations(await messagesApi.listConversations());
      setError(null);
    } catch (err) {
      setError(errorMessage(err, 'Could not load your messages'));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // A message arriving while this list is open reorders it, the same as if the
  // screen had been reopened.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onMessage = (_message: DirectMessage) => void load();
    socket.on('dm:message', onMessage);
    return () => {
      socket.off('dm:message', onMessage);
    };
  }, [load]);

  const open = useCallback(
    (conversation: Conversation) => {
      navigation.navigate(APP_ROUTES.chat, {
        conversationId: conversation.id,
        user: conversation.user,
      });
    },
    [navigation],
  );

  return (
    <Screen inTabs>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Between rooms</Text>
        <Text style={styles.title}>Messages</Text>
      </View>

      {error ? <Banner message={error} /> : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={color.you} />
        </View>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={item => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={conversations.length === 0 ? styles.emptyWrap : styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No messages yet</Text>
              <Text style={styles.emptyBody}>
                You can message anyone you are friends with. Add someone from the Friends screen,
                then start here.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const mine = item.lastMessage?.senderId === me?.id;

            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Conversation with ${item.user.name}${
                  item.unread > 0 ? `, ${item.unread} unread` : ''
                }`}
                onPress={() => open(item)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <Avatar name={item.user.name} avatarUrl={item.user.avatarUrl} />

                <View style={styles.rowText}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.user.name}
                  </Text>
                  <Text
                    style={[styles.preview, item.unread > 0 && styles.previewUnread]}
                    numberOfLines={1}>
                    {item.lastMessage
                      ? `${mine ? 'You: ' : ''}${item.lastMessage.body}`
                      : 'No messages yet'}
                  </Text>
                </View>

                <View style={styles.rowMeta}>
                  <Text style={styles.time}>{relativeTime(item.lastMessageAt)}</Text>
                  {item.unread > 0 ? (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{item.unread}</Text>
                    </View>
                  ) : null}
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}

/** Coarse on purpose: the exact minute a message arrived is not information. */
function relativeTime(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? '1d' : `${days}d`;
}

const styles = StyleSheet.create({
  header: { paddingVertical: space.lg },
  eyebrow: { ...type.label, fontSize: 10, letterSpacing: 1.8, color: color.boneFaint },
  title: { ...type.title, marginTop: space.xs, color: color.bone },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { gap: space.sm, paddingBottom: space.xxl },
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
  rowText: { flex: 1, gap: 2 },
  name: { ...type.body, color: color.bone },
  preview: { ...type.body, fontSize: 13, color: color.boneFaint },
  previewUnread: { color: color.bone },

  rowMeta: { alignItems: 'flex-end', gap: space.xs },
  time: { ...type.timecode, fontSize: 10, color: color.boneFaint },
  badge: {
    minWidth: 20,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: color.you,
    alignItems: 'center',
  },
  badgeText: { ...type.label, fontSize: 10, color: color.ink },

  emptyWrap: { flexGrow: 1, justifyContent: 'center' },
  empty: { gap: space.sm, paddingBottom: space.xxl },
  emptyTitle: { ...type.title, fontSize: 20, color: color.bone },
  emptyBody: { ...type.body, color: color.boneDim, maxWidth: 320 },

  pressed: { opacity: 0.7 },
});
