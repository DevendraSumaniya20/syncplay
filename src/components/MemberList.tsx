import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { color, font, label as labelStyle, space } from '../theme';
import type { Member } from '../types/api';
import { formatLastSeen } from '../utils/time';

interface MemberListProps {
  members: Member[];
  currentUserId: string | null;
}

export function MemberList({ members, currentUserId }: MemberListProps): React.JSX.Element {
  const online = members.filter(m => m.isOnline).length;

  return (
    <View style={styles.wrapper}>
      <View style={styles.header}>
        <Text style={styles.label}>Listening</Text>
        <Text style={styles.count}>
          {online}/{members.length}
        </Text>
      </View>

      {members.map(member => (
        <View key={member.userId} style={styles.row}>
          <View
            style={[styles.dot, { backgroundColor: member.isOnline ? color.amber : color.line }]}
          />
          <Text style={[styles.name, !member.isOnline && styles.nameOffline]} numberOfLines={1}>
            {member.name}
            {member.userId === currentUserId ? ' (you)' : ''}
          </Text>
          {member.role === 'host' ? <Text style={styles.host}>Host</Text> : null}
          {!member.isOnline ? (
            <Text style={styles.lastSeen}>{formatLastSeen(member.lastSeenAt)}</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { paddingTop: space.lg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.md,
  },
  label: labelStyle,
  count: { fontFamily: font.mono, fontSize: 11, letterSpacing: 1, color: color.boneFaint },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  name: { flex: 1, fontFamily: font.sans, fontSize: 15, color: color.bone },
  nameOffline: { color: color.boneFaint },
  host: {
    fontFamily: font.mono,
    fontSize: 10,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: color.amber,
  },
  lastSeen: { fontFamily: font.mono, fontSize: 11, color: color.boneFaint },
});
