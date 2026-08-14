import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Bubble, GiftedChat, InputToolbar, Send, type IMessage } from 'react-native-gifted-chat';
import { Avatar } from '../../components/ui/Avatar';
import { Banner } from '../../components/ui/Banner';
import { Screen } from '../../components/ui/Screen';
import { errorMessage } from '../../services/api/client';
import * as messagesApi from '../../services/api/messages';
import { avatarSource } from '../../services/api/users';
import { getSocket } from '../../services/socket/socket';
import { useAuthStore } from '../../store/auth';
import { color, radius, space, type } from '../../theme';
import type { AppScreenProps } from '../../app/navigation/types';
import type { DirectMessage } from '../../types/api';

type Props = AppScreenProps<'Chat'>;

/**
 * One thread, with one friend.
 *
 * Gifted Chat owns the list, the composer and the keyboard; everything here is
 * either translation between its shape and the server's, or theming so it
 * belongs to this app rather than looking like a library demo. Your messages
 * are warm and theirs are cool — the same legend the transport uses, so a
 * screenshot of this screen still says which side you are on.
 */
export function ChatScreen({ navigation, route }: Props): React.JSX.Element {
  const { conversationId, user } = route.params;
  const me = useAuthStore(state => state.user);

  const [messages, setMessages] = useState<IMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toGifted = useCallback(
    (message: DirectMessage): IMessage => ({
      _id: message.id,
      text: message.body,
      createdAt: new Date(message.createdAt),
      user: {
        _id: message.senderId,
        name: message.senderName,
        avatar: avatarSource(message.senderAvatarUrl)?.uri,
      },
    }),
    [],
  );

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const page = await messagesApi.listMessages(conversationId);
        if (cancelled) return;
        // The server already returns newest first, which is the order Gifted
        // Chat renders in — no reversing on either side.
        setMessages(page.messages.map(toGifted));
        setCursor(page.nextCursor);
        await messagesApi.markRead(conversationId);
      } catch (err) {
        if (!cancelled) setError(errorMessage(err, 'Could not open this conversation'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [conversationId, toGifted]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onMessage = (message: DirectMessage) => {
      if (message.conversationId !== conversationId) return;

      setMessages(current =>
        // The sender receives its own message back; appending it again would
        // show every sent line twice.
        current.some(m => m._id === message.id)
          ? current
          : GiftedChat.append(current, [toGifted(message)]),
      );

      // Read the moment it lands — the thread is open, so it has been seen.
      if (message.senderId !== me?.id) void messagesApi.markRead(conversationId);
    };

    const onTyping = ({ userId }: { userId: string }) => {
      if (userId !== user.id) return;
      setTyping(true);
      if (typingTimer.current) clearTimeout(typingTimer.current);
      // No "stopped typing" event exists, so the indicator expires on its own.
      typingTimer.current = setTimeout(() => setTyping(false), 3_000);
    };

    socket.on('dm:message', onMessage);
    socket.on('dm:typing', onTyping);
    return () => {
      socket.off('dm:message', onMessage);
      socket.off('dm:typing', onTyping);
      if (typingTimer.current) clearTimeout(typingTimer.current);
    };
  }, [conversationId, me?.id, toGifted, user.id]);

  const loadEarlier = useCallback(async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await messagesApi.listMessages(conversationId, cursor);
      setMessages(current => [...current, ...page.messages.map(toGifted)]);
      setCursor(page.nextCursor);
    } catch {
      // Scrollback that fails to extend is not worth interrupting the thread for.
    } finally {
      setLoadingMore(false);
    }
  }, [conversationId, cursor, loadingMore, toGifted]);

  const onSend = useCallback(
    (outgoing: IMessage[] = []) => {
      const text = outgoing[0]?.text?.trim();
      if (!text) return;

      // Not appended here: the server echoes the stored message back over the
      // socket, and rendering it once means there is only one id in play.
      messagesApi.sendMessage(user.id, text).catch(err => {
        setError(errorMessage(err, 'That message did not send'));
      });
    },
    [user.id],
  );

  const giftedUser = useMemo(
    () => ({ _id: me?.id ?? 'unknown', name: me?.name ?? '' }),
    [me?.id, me?.name],
  );

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          hitSlop={12}>
          <Text style={styles.back}>‹</Text>
        </Pressable>
        <Avatar name={user.name} avatarUrl={user.avatarUrl} size={36} />
        <View style={styles.headerText}>
          <Text style={styles.headerName} numberOfLines={1}>
            {user.name}
          </Text>
          {typing ? <Text style={styles.typing}>typing…</Text> : null}
        </View>
      </View>

      {error ? (
        <View style={styles.bannerWrap}>
          <Banner message={error} />
        </View>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={color.you} />
        </View>
      ) : (
        // Parameterised explicitly: left to infer, the generic recurses through
        // its own prop types until the compiler gives up.
        <GiftedChat<IMessage>
          messages={messages}
          onSend={onSend}
          user={giftedUser}
          isSendButtonAlwaysVisible
          isAvatarOnTop
          timeTextStyle={{ left: styles.timeLeft, right: styles.timeRight }}
          messagesContainerStyle={styles.messages}
          textInputProps={{
            placeholder: `Message ${user.name}`,
            placeholderTextColor: color.boneFaint,
            style: styles.composer,
            onChangeText: (text: string) => {
              if (text.length > 0) messagesApi.sendTyping(user.id);
            },
          }}
          loadEarlierMessagesProps={{
            isAvailable: Boolean(cursor),
            isLoading: loadingMore,
            isInfiniteScrollEnabled: true,
            onPress: () => void loadEarlier(),
            label: 'Earlier messages',
            textStyle: styles.loadEarlier,
            activityIndicatorColor: color.you,
          }}
          renderBubble={props => (
            <Bubble
              {...props}
              wrapperStyle={{ left: styles.bubbleLeft, right: styles.bubbleRight }}
              textStyle={{ left: styles.textLeft, right: styles.textRight }}
            />
          )}
          renderInputToolbar={props => (
            <InputToolbar<IMessage> {...props} containerStyle={styles.toolbar} />
          )}
          // Only the two fields the button needs. Spreading the whole prop bag
          // sends the generic recursing until the compiler gives up.
          renderSend={({ text, onSend: send }) => (
            <Send<IMessage>
              text={text}
              onSend={send}
              containerStyle={styles.sendWrap}
              isSendButtonAlwaysVisible>
              <Text style={styles.sendLabel}>Send</Text>
            </Send>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.line,
  },
  back: { ...type.body, fontSize: 32, lineHeight: 34, color: color.bone },
  headerText: { flex: 1 },
  headerName: { ...type.title, fontSize: 17, color: color.bone },
  typing: { ...type.label, fontSize: 9, color: color.room },

  bannerWrap: { paddingHorizontal: space.lg, paddingTop: space.sm },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  messages: { backgroundColor: color.ink },
  // Theirs is cool, yours is warm — the app's legend, applied to a transcript.
  bubbleLeft: { backgroundColor: color.panelRaised, borderRadius: radius.md },
  bubbleRight: { backgroundColor: color.you, borderRadius: radius.md },
  textLeft: { ...type.body, color: color.bone },
  textRight: { ...type.body, color: color.ink },
  timeLeft: { ...type.timecode, fontSize: 10, color: color.boneFaint },
  timeRight: { ...type.timecode, fontSize: 10, color: color.ink, opacity: 0.7 },

  toolbar: {
    backgroundColor: color.panel,
    borderTopColor: color.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: space.xs,
  },
  loadEarlier: { ...type.label, fontSize: 10, color: color.boneDim },
  composer: {
    ...type.body,
    color: color.bone,
    backgroundColor: color.panelRaised,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    paddingTop: 10,
    paddingBottom: 10,
    marginLeft: space.md,
    marginRight: space.sm,
  },
  sendWrap: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingRight: space.md,
    height: 44,
  },
  sendLabel: { ...type.label, color: color.you },
});
