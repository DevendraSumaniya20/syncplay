import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../components/ui/Button';
import { Screen } from '../../components/ui/Screen';
import { API_URL } from '../../config';
import { getClockOffsetMs, measureClockOffset } from '../../services/socket/socket';
import { useAuthStore } from '../../store/auth';
import { color, radius, space, type } from '../../theme';

/**
 * The account, and the two numbers that explain the app's behaviour when it
 * misbehaves: which server this device is talking to, and how far its clock sits
 * from that server's. Sync problems are almost always one of those two, so they
 * belong somewhere a person can read them out over a call.
 */
export function ProfileScreen(): React.JSX.Element {
  const user = useAuthStore(state => state.user);
  const signOut = useAuthStore(state => state.signOut);

  const [offsetMs, setOffsetMs] = useState(getClockOffsetMs());
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setOffsetMs(getClockOffsetMs()), 2_000);
    return () => clearInterval(timer);
  }, []);

  const remeasure = useCallback(async () => {
    setOffsetMs(await measureClockOffset());
  }, []);

  const handleSignOut = useCallback(async () => {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }, [signOut]);

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.identity}>
          <View style={styles.avatar}>
            <Text style={styles.initial}>{(user?.name ?? '?').charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={styles.name}>{user?.name ?? ''}</Text>
          <Text style={styles.email}>{user?.email ?? ''}</Text>
        </View>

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

        <Button label="Measure again" variant="secondary" onPress={() => void remeasure()} />

        <View style={styles.footer}>
          <Button
            label="Sign out"
            variant="ghost"
            loading={signingOut}
            onPress={() => void handleSignOut()}
          />
        </View>
      </ScrollView>
    </Screen>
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
  scroll: { gap: space.md, paddingVertical: space.lg, paddingBottom: space.xxl },

  identity: { alignItems: 'center', gap: space.xs, paddingBottom: space.lg },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.panelRaised,
    borderWidth: 1,
    borderColor: color.line,
    marginBottom: space.sm,
  },
  initial: { fontFamily: type.display.fontFamily, fontSize: 28, fontWeight: '700', color: color.you },
  name: { fontFamily: type.display.fontFamily, fontSize: 22, fontWeight: '700', color: color.bone },
  email: { fontFamily: type.body.fontFamily, fontSize: 14, color: color.boneDim },

  sectionLabel: {
    fontFamily: type.timecode.fontFamily,
    fontSize: 11,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: color.boneFaint,
  },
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
  rowLabel: { fontFamily: type.body.fontFamily, fontSize: 15, color: color.boneDim },
  rowValue: { fontFamily: type.timecode.fontFamily, fontSize: 13, letterSpacing: 0.8, color: color.bone, flexShrink: 1 },
  divider: { height: 1, backgroundColor: color.line },

  note: {
    fontFamily: type.body.fontFamily,
    fontSize: 13,
    lineHeight: 20,
    color: color.boneFaint,
    paddingBottom: space.sm,
  },
  footer: { paddingTop: space.xl },
});
