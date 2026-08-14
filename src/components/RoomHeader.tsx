import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, space, type } from '../theme';

interface RoomHeaderProps {
  name: string;
  code: string;
  isLive: boolean;
  onBack: () => void;
  onShare: () => void;
}

export function RoomHeader({
  name,
  code,
  isLive,
  onBack,
  onShare,
}: RoomHeaderProps): React.JSX.Element {
  return (
    <View style={styles.wrapper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back to rooms"
        onPress={onBack}
        hitSlop={12}
        style={({ pressed }) => pressed && styles.pressed}>
        <Text style={styles.back}>‹</Text>
      </Pressable>

      <View style={styles.middle}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Room code ${code.split('').join(' ')}. Share it.`}
          onPress={onShare}
          hitSlop={8}
          style={styles.codeChip}>
          <Text style={styles.code}>{code}</Text>
          <Text style={styles.share}>share</Text>
        </Pressable>
      </View>

      {/* Cool, because being live is a fact about the room rather than this device. */}
      <View style={styles.lampWrapper}>
        <View style={[styles.lamp, { backgroundColor: isLive ? color.room : color.line }]} />
        <Text style={[styles.lampLabel, isLive && styles.lampLabelLive]}>
          {isLive ? 'on air' : 'idle'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
  },
  back: { color: color.bone, fontSize: 34, lineHeight: 36, fontFamily: type.body.fontFamily },
  middle: { flex: 1 },
  name: { ...type.title, fontSize: 18, color: color.bone },
  codeChip: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, marginTop: 3 },
  code: { ...type.code, fontSize: 15, letterSpacing: 3, color: color.bone },
  share: { ...type.label, fontSize: 10, letterSpacing: 1.4, color: color.boneFaint },
  lampWrapper: { alignItems: 'flex-end', gap: space.xs },
  lamp: { width: 8, height: 8, borderRadius: 4 },
  lampLabel: { ...type.label, fontSize: 9, color: color.boneFaint },
  lampLabelLive: { color: color.room },
  pressed: { opacity: 0.6 },
});
