import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { color, label as labelStyle, space, type } from '../theme';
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
          {/*
            The same legend the ring uses: warm is this device, cool is everyone
            else, hollow is nobody currently listening.
          */}
          <View
            style={[
              styles.dot,
              !member.isOnline
                ? styles.dotOffline
                : { backgroundColor: member.userId === currentUserId ? color.you : color.room },
            ]}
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
  count: { ...type.timecode, fontSize: 11, color: color.boneFaint },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dotOffline: { backgroundColor: 'transparent', borderWidth: 1, borderColor: color.line },
  name: { flex: 1, ...type.body, color: color.bone },
  nameOffline: { color: color.boneFaint },
  host: { ...type.label, fontSize: 10, letterSpacing: 1.4, color: color.you },
  lastSeen: { ...type.timecode, fontSize: 11, color: color.boneFaint },
});
