import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, font, radius, space } from '../../theme';

interface PlayerControlsProps {
  isPlaying: boolean;
  isHost: boolean;
  disabled: boolean;
  onPlayPause: () => void;
  onSeekBy: (seconds: number) => void;
  onResync: () => void;
}

/**
 * Only the host gets transport controls. Everyone else gets the one control
 * that is theirs to press: re-align my player with the room.
 */
export function PlayerControls({
  isPlaying,
  isHost,
  disabled,
  onPlayPause,
  onSeekBy,
  onResync,
}: PlayerControlsProps): React.JSX.Element {
  if (!isHost) {
    return (
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Re-align with the room"
          onPress={onResync}
          style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
          <Text style={styles.secondaryLabel}>Re-align</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back 15 seconds"
        disabled={disabled}
        onPress={() => onSeekBy(-15)}
        style={({ pressed }) => [styles.skip, pressed && styles.pressed, disabled && styles.faded]}>
        <Text style={styles.skipLabel}>−15</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? 'Pause for everyone' : 'Play for everyone'}
        disabled={disabled}
        onPress={onPlayPause}
        style={({ pressed }) => [
          styles.primary,
          pressed && styles.pressed,
          disabled && styles.faded,
        ]}>
        <Text style={styles.primaryGlyph}>{isPlaying ? '❚❚' : '▶'}</Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Forward 15 seconds"
        disabled={disabled}
        onPress={() => onSeekBy(15)}
        style={({ pressed }) => [styles.skip, pressed && styles.pressed, disabled && styles.faded]}>
        <Text style={styles.skipLabel}>+15</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xl,
  },
  primary: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: color.amber,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryGlyph: { color: color.ink, fontSize: 22, fontFamily: font.sans },
  skip: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: color.line,
  },
  skipLabel: { color: color.bone, fontFamily: font.mono, fontSize: 13, letterSpacing: 0.5 },
  secondary: {
    paddingVertical: space.md,
    paddingHorizontal: space.xl,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.panel,
  },
  secondaryLabel: {
    color: color.bone,
    fontFamily: font.mono,
    fontSize: 12,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  pressed: { opacity: 0.7 },
  faded: { opacity: 0.35 },
});
