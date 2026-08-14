import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, font, space } from '../theme';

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

      <View style={styles.lampWrapper}>
        <View style={[styles.lamp, { backgroundColor: isLive ? color.amber : color.line }]} />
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
  back: { color: color.bone, fontSize: 34, lineHeight: 36, fontFamily: font.sans },
  middle: { flex: 1 },
  name: { color: color.bone, fontFamily: font.sansMedium, fontSize: 17, fontWeight: '600' },
  codeChip: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, marginTop: 3 },
  code: {
    color: color.amber,
    fontFamily: font.mono,
    fontSize: 15,
    letterSpacing: 3,
  },
  share: {
    color: color.boneFaint,
    fontFamily: font.mono,
    fontSize: 10,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  lampWrapper: { alignItems: 'flex-end', gap: space.xs },
  lamp: { width: 8, height: 8, borderRadius: 4 },
  lampLabel: {
    fontFamily: font.mono,
    fontSize: 9,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: color.boneFaint,
  },
  lampLabelLive: { color: color.amber },
  pressed: { opacity: 0.6 },
});
