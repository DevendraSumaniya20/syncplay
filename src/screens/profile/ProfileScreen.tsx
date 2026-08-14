import React, { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Avatar } from '../../components/ui/Avatar';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Screen } from '../../components/ui/Screen';
import { TextField } from '../../components/ui/TextField';
import { API_URL } from '../../config';
import { errorMessage } from '../../services/api/client';
import * as usersApi from '../../services/api/users';
import { chooseImage } from '../../services/imagePicker';
import { getClockOffsetMs, measureClockOffset } from '../../services/socket/socket';
import { useAuthStore } from '../../store/auth';
import { color, radius, space, type } from '../../theme';
import { APP_ROUTES, TAB_ROUTES } from '../../app/navigation/routes';
import type { TabScreenProps } from '../../app/navigation/types';
import type { Self } from '../../types/api';

type Props = TabScreenProps<typeof TAB_ROUTES.profile>;

/**
 * You, as other people see you — plus the two numbers that explain the app's
 * behaviour when it misbehaves. Sync problems are almost always the server
 * address or the clock offset, so they sit somewhere a person can read them out
 * over a call rather than buried in a debug screen.
 */
export function ProfileScreen({ navigation }: Props): React.JSX.Element {
  const signOut = useAuthStore(state => state.signOut);

  const [profile, setProfile] = useState<Self | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [offsetMs, setOffsetMs] = useState(getClockOffsetMs());

  const load = useCallback(async () => {
    try {
      const me = await usersApi.getSelf();
      setProfile(me);
      setName(me.name);
      setBio(me.bio ?? '');
      setError(null);
    } catch (err) {
      setError(errorMessage(err, 'Could not load your profile'));
    }
  }, []);

  // Re-read on focus: a friend request accepted elsewhere changes the badge,
  // and returning to this tab is when a person expects to see that.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    const timer = setInterval(() => setOffsetMs(getClockOffsetMs()), 2_000);
    return () => clearInterval(timer);
  }, []);

  const changeAvatar = useCallback(() => {
    chooseImage(image => {
      if (!image) return;
      setBusy(true);
      usersApi
        .uploadAvatar(image)
        .then(setProfile)
        .catch(err => setError(errorMessage(err, 'Could not upload that picture')))
        .finally(() => setBusy(false));
    });
  }, []);

  const removeAvatar = useCallback(async () => {
    setBusy(true);
    try {
      setProfile(await usersApi.removeAvatar());
    } catch (err) {
      setError(errorMessage(err, 'Could not remove your picture'));
    } finally {
      setBusy(false);
    }
  }, []);

  const save = useCallback(async () => {
    setBusy(true);
    try {
      const next = await usersApi.updateProfile({
        name: name.trim(),
        bio: bio.trim() === '' ? null : bio.trim(),
      });
      setProfile(next);
      setEditing(false);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, 'Could not save your profile'));
    } finally {
      setBusy(false);
    }
  }, [bio, name]);

  if (!profile) {
    return (
      <Screen inTabs>
        <View style={styles.center}>
          {error ? <Banner message={error} /> : <ActivityIndicator color={color.you} />}
        </View>
      </Screen>
    );
  }

  return (
    <Screen inTabs>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {error ? <Banner message={error} /> : null}

        <View style={styles.identity}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change your profile picture"
            onPress={changeAvatar}
            disabled={busy}
            style={({ pressed }) => pressed && styles.pressed}>
            <Avatar name={profile.name} avatarUrl={profile.avatarUrl} size={96} isSelf />
            <View style={styles.avatarBadge}>
              <Text style={styles.avatarBadgeText}>{busy ? '···' : 'edit'}</Text>
            </View>
          </Pressable>

          {profile.avatarUrl ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => void removeAvatar()}
              hitSlop={8}
              style={({ pressed }) => pressed && styles.pressed}>
              <Text style={styles.removePhoto}>Remove photo</Text>
            </Pressable>
          ) : null}
        </View>

        {editing ? (
          <View style={styles.form}>
            <TextField label="Name" value={name} onChangeText={setName} maxLength={60} />
            <TextField
              label="Bio"
              value={bio}
              onChangeText={setBio}
              maxLength={200}
              multiline
              placeholder="What you listen to, or who you listen with"
            />
            <View style={styles.formActions}>
              <Button label="Save" onPress={() => void save()} loading={busy} />
              <Button
                label="Cancel"
                variant="ghost"
                onPress={() => {
                  setName(profile.name);
                  setBio(profile.bio ?? '');
                  setEditing(false);
                }}
              />
            </View>
          </View>
        ) : (
          <View style={styles.identityText}>
            <Text style={styles.name}>{profile.name}</Text>
            <Text style={styles.email}>{profile.email}</Text>
            {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setEditing(true)}
              hitSlop={8}
              style={({ pressed }) => pressed && styles.pressed}>
              <Text style={styles.editProfile}>Edit profile</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.stats}>
          <Stat label="Friends" value={profile.friends} />
          <Stat label="Followers" value={profile.followers} />
          <Stat label="Following" value={profile.following} />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Friends and requests. ${profile.pendingFriendRequests} waiting.`}
          onPress={() => navigation.navigate(APP_ROUTES.friends)}
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
          <Text style={styles.linkLabel}>Friends and requests</Text>
          {profile.pendingFriendRequests > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{profile.pendingFriendRequests}</Text>
            </View>
          ) : null}
          <Text style={styles.chevron}>›</Text>
        </Pressable>

        <Text style={styles.sectionLabel}>Connection</Text>
        <View style={styles.card}>
          <Row label="Server" value={API_URL.replace(/^https?:\/\//, '')} />
          <View style={styles.divider} />
          <Row
            label="Clock offset"
            value={`${offsetMs >= 0 ? '+' : ''}${Math.round(offsetMs)} ms`}
          />
        </View>
        <Text style={styles.note}>
          Your phone's clock and the server's are never quite the same. SyncPlay measures the
          difference and plays around it — this is that measurement.
        </Text>

        <Button
          label="Measure again"
          variant="secondary"
          onPress={() => void measureClockOffset().then(setOffsetMs)}
        />

        <View style={styles.footer}>
          <Button label="Sign out" variant="ghost" onPress={() => void signOut()} />
        </View>
      </ScrollView>
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: number }): React.JSX.Element {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { gap: space.md, paddingVertical: space.lg, paddingBottom: space.xxl },

  identity: { alignItems: 'center', gap: space.sm },
  avatarBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: color.you,
  },
  avatarBadgeText: { ...type.label, fontSize: 9, color: color.ink },
  removePhoto: { ...type.label, fontSize: 10, color: color.boneFaint },

  identityText: { alignItems: 'center', gap: space.xs },
  name: { ...type.title, color: color.bone },
  email: { ...type.body, fontSize: 14, color: color.boneDim },
  bio: { ...type.body, color: color.boneDim, textAlign: 'center', maxWidth: 300 },
  editProfile: { ...type.label, color: color.you, paddingVertical: space.sm },

  form: { paddingTop: space.md },
  formActions: { gap: space.sm },

  stats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: space.md,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: color.line,
  },
  stat: { alignItems: 'center', gap: space.xs },
  statValue: { ...type.readout, fontSize: 20, color: color.bone },
  statLabel: { ...type.label, fontSize: 10, color: color.boneFaint },

  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: color.panel,
    borderWidth: 1,
    borderColor: color.line,
  },
  linkLabel: { ...type.body, flex: 1, color: color.bone },
  badge: {
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: color.you,
    alignItems: 'center',
  },
  badgeText: { ...type.label, fontSize: 10, color: color.ink },
  chevron: { ...type.body, fontSize: 20, color: color.boneFaint },

  sectionLabel: { ...type.label, color: color.boneFaint, marginTop: space.sm },
  card: {
    borderRadius: radius.md,
    backgroundColor: color.panel,
    borderWidth: 1,
    borderColor: color.line,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    padding: space.md,
  },
  rowLabel: { ...type.body, color: color.boneDim },
  rowValue: { ...type.timecode, color: color.bone, flexShrink: 1 },
  divider: { height: 1, backgroundColor: color.line },

  note: { ...type.body, fontSize: 13, lineHeight: 20, color: color.boneFaint },
  footer: { paddingTop: space.xl },
  pressed: { opacity: 0.7 },
});
