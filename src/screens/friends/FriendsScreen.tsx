import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Avatar } from '../../components/ui/Avatar';
import { Banner } from '../../components/ui/Banner';
import { Screen } from '../../components/ui/Screen';
import { errorMessage } from '../../services/api/client';
import * as messagesApi from '../../services/api/messages';
import * as usersApi from '../../services/api/users';
import { getSocket } from '../../services/socket/socket';
import { color, radius, space, type } from '../../theme';
import { APP_ROUTES } from '../../app/navigation/routes';
import type { AppScreenProps } from '../../app/navigation/types';
import type { FriendRequest, FriendSummary, UserSearchResult } from '../../types/api';

type Props = AppScreenProps<'Friends'>;
type Tab = 'requests' | 'friends' | 'find';

/**
 * Three lists behind one screen: who is asking, who is already here, and how to
 * find someone new. They are tabs rather than three destinations because they
 * are the same task at three stages, and a person who declines a request
 * usually wants to look at the next one, not navigate back.
 */
export function FriendsScreen({ navigation }: Props): React.JSX.Element {
  const [tab, setTab] = useState<Tab>('requests');
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [friends, setFriends] = useState<FriendSummary[]>([]);
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingIds, setPendingIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    try {
      const [incoming, list] = await Promise.all([
        usersApi.listFriendRequests('incoming'),
        usersApi.listFriends(),
      ]);
      setRequests(incoming);
      setFriends(list);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, 'Could not load your friends'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // A request that arrives while this screen is open should land in the list,
  // not wait for a pull-to-refresh nobody thinks to do.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onRequest = (request: FriendRequest) => {
      setRequests(current =>
        current.some(r => r.id === request.id) ? current : [request, ...current],
      );
    };
    const onAccepted = () => void load();

    socket.on('friend:request', onRequest);
    socket.on('friend:accepted', onAccepted);
    return () => {
      socket.off('friend:request', onRequest);
      socket.off('friend:accepted', onAccepted);
    };
  }, [load]);

  // Debounced: a search per keystroke would be a request per keystroke.
  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }

    const timer = setTimeout(() => {
      usersApi
        .searchUsers(query.trim())
        .then(setResults)
        .catch(() => setResults([]));
    }, 350);

    return () => clearTimeout(timer);
  }, [query]);

  const answer = useCallback(
    async (request: FriendRequest, accept: boolean) => {
      setPendingIds(current => [...current, request.id]);
      try {
        if (accept) await usersApi.acceptFriendRequest(request.id);
        else await usersApi.declineFriendRequest(request.id);

        setRequests(current => current.filter(r => r.id !== request.id));
        if (accept) setFriends(await usersApi.listFriends());
      } catch (err) {
        setError(errorMessage(err, 'That did not go through'));
      } finally {
        setPendingIds(current => current.filter(id => id !== request.id));
      }
    },
    [],
  );

  const openChat = useCallback(
    async (friend: FriendSummary) => {
      setPendingIds(current => [...current, friend.id]);
      try {
        // The thread may not exist yet; opening it is what creates it.
        const conversation = await messagesApi.openConversation(friend.id);
        navigation.navigate(APP_ROUTES.chat, {
          conversationId: conversation.id,
          user: conversation.user,
        });
      } catch (err) {
        setError(errorMessage(err, 'Could not open that conversation'));
      } finally {
        setPendingIds(current => current.filter(id => id !== friend.id));
      }
    },
    [navigation],
  );

  const add = useCallback(async (user: UserSearchResult) => {
    setPendingIds(current => [...current, user.id]);
    try {
      const { autoAccepted } = await usersApi.sendFriendRequest(user.id);
      // Both people had asked, so this closed the loop rather than opening one.
      setResults(current =>
        current.map(u =>
          u.id === user.id ? { ...u, friendState: autoAccepted ? 'friends' : 'outgoing' } : u,
        ),
      );
      if (autoAccepted) setFriends(await usersApi.listFriends());
    } catch (err) {
      setError(errorMessage(err, 'Could not send that request'));
    } finally {
      setPendingIds(current => current.filter(id => id !== user.id));
    }
  }, []);

  return (
    <Screen>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          hitSlop={12}>
          <Text style={styles.back}>‹</Text>
        </Pressable>
        <Text style={styles.title}>Friends</Text>
      </View>

      <View style={styles.tabs}>
        <TabButton
          label={requests.length > 0 ? `Requests (${requests.length})` : 'Requests'}
          active={tab === 'requests'}
          onPress={() => setTab('requests')}
        />
        <TabButton label="Friends" active={tab === 'friends'} onPress={() => setTab('friends')} />
        <TabButton label="Find" active={tab === 'find'} onPress={() => setTab('find')} />
      </View>

      {error ? <Banner message={error} /> : null}

      {tab === 'find' ? (
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search by name"
          placeholderTextColor={color.boneFaint}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.search}
        />
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={color.you} />
        </View>
      ) : tab === 'requests' ? (
        <FlatList
          data={requests}
          keyExtractor={item => item.id}
          contentContainerStyle={requests.length === 0 ? styles.emptyWrap : styles.list}
          ListEmptyComponent={
            <Empty
              title="No requests"
              body="When someone asks to be your friend, they show up here."
            />
          }
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Avatar name={item.user.name} avatarUrl={item.user.avatarUrl} />
              <View style={styles.rowText}>
                <Text style={styles.rowName}>{item.user.name}</Text>
                {item.message ? (
                  <Text style={styles.rowMeta} numberOfLines={2}>
                    {item.message}
                  </Text>
                ) : null}
              </View>
              <View style={styles.actions}>
                <Action
                  label="Accept"
                  primary
                  disabled={pendingIds.includes(item.id)}
                  onPress={() => void answer(item, true)}
                />
                <Action
                  label="Decline"
                  disabled={pendingIds.includes(item.id)}
                  onPress={() => void answer(item, false)}
                />
              </View>
            </View>
          )}
        />
      ) : tab === 'friends' ? (
        <FlatList
          data={friends}
          keyExtractor={item => item.id}
          contentContainerStyle={friends.length === 0 ? styles.emptyWrap : styles.list}
          ListEmptyComponent={
            <Empty
              title="No friends yet"
              body="Find someone you have listened with, and ask."
            />
          }
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Avatar name={item.name} avatarUrl={item.avatarUrl} />
              <View style={styles.rowText}>
                <Text style={styles.rowName}>{item.name}</Text>
                {item.bio ? (
                  <Text style={styles.rowMeta} numberOfLines={1}>
                    {item.bio}
                  </Text>
                ) : null}
              </View>
              {/* A friendship that leads nowhere is just a number on a profile. */}
              <Action
                label="Message"
                disabled={pendingIds.includes(item.id)}
                onPress={() => void openChat(item)}
              />
            </View>
          )}
        />
      ) : (
        <FlatList
          data={results}
          keyExtractor={item => item.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={results.length === 0 ? styles.emptyWrap : styles.list}
          ListEmptyComponent={
            <Empty
              title={query.trim().length < 2 ? 'Find people' : 'Nobody by that name'}
              body={
                query.trim().length < 2
                  ? 'Type at least two characters of a name.'
                  : 'Check the spelling, or ask them what name they signed up with.'
              }
            />
          }
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Avatar name={item.name} avatarUrl={item.avatarUrl} />
              <View style={styles.rowText}>
                <Text style={styles.rowName}>{item.name}</Text>
                {item.bio ? (
                  <Text style={styles.rowMeta} numberOfLines={1}>
                    {item.bio}
                  </Text>
                ) : null}
              </View>
              <FriendStateAction
                state={item.friendState}
                busy={pendingIds.includes(item.id)}
                onAdd={() => void add(item)}
              />
            </View>
          )}
        />
      )}
    </Screen>
  );
}

/** The label is the state — "Add" only appears when adding is what happens. */
function FriendStateAction({
  state,
  busy,
  onAdd,
}: {
  state: UserSearchResult['friendState'];
  busy: boolean;
  onAdd: () => void;
}): React.JSX.Element {
  if (state === 'friends') return <Text style={styles.stateLabel}>Friends</Text>;
  if (state === 'outgoing') return <Text style={styles.stateLabel}>Asked</Text>;
  if (state === 'incoming') return <Text style={styles.stateLabel}>Asked you</Text>;
  return <Action label="Add" primary disabled={busy} onPress={onAdd} />;
}

function TabButton({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.tab, active && styles.tabActive]}>
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
    </Pressable>
  );
}

function Action({
  label,
  primary = false,
  disabled,
  onPress,
}: {
  label: string;
  primary?: boolean;
  disabled: boolean;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        primary && styles.actionPrimary,
        pressed && styles.pressed,
        disabled && styles.faded,
      ]}>
      <Text style={[styles.actionLabel, primary && styles.actionLabelPrimary]}>{label}</Text>
    </Pressable>
  );
}

function Empty({ title, body }: { title: string; body: string }): React.JSX.Element {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  back: { ...type.body, fontSize: 32, lineHeight: 34, color: color.bone },
  title: { ...type.title, color: color.bone },

  tabs: { flexDirection: 'row', gap: space.sm, paddingBottom: space.md },
  tab: {
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.line,
  },
  tabActive: { backgroundColor: color.panelRaised, borderColor: color.you },
  tabLabel: { ...type.label, fontSize: 10, color: color.boneFaint },
  tabLabelActive: { color: color.bone },

  search: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.panelRaised,
    paddingHorizontal: space.md,
    marginBottom: space.md,
    color: color.bone,
    fontFamily: type.body.fontFamily,
    fontSize: 15,
  },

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
  rowName: { ...type.body, color: color.bone },
  rowMeta: { ...type.body, fontSize: 13, color: color.boneFaint },

  actions: { gap: space.xs, alignItems: 'flex-end' },
  action: {
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.line,
    minWidth: 88,
    alignItems: 'center',
  },
  actionPrimary: { backgroundColor: color.you, borderColor: color.you },
  actionLabel: { ...type.label, fontSize: 10, color: color.bone },
  actionLabelPrimary: { color: color.ink },
  stateLabel: { ...type.label, fontSize: 10, color: color.boneFaint },

  emptyWrap: { flexGrow: 1, justifyContent: 'center' },
  empty: { gap: space.sm, paddingBottom: space.xxl },
  emptyTitle: { ...type.title, fontSize: 20, color: color.bone },
  emptyBody: { ...type.body, color: color.boneDim, maxWidth: 320 },

  pressed: { opacity: 0.7 },
  faded: { opacity: 0.4 },
});
