import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, space, type } from '../../theme';

interface PlayerControlsProps {
  disabled: boolean;
  onSeekBy: (seconds: number) => void;
}

/**
 * Skip, either side of the ring.
 *
 * Outside the instrument rather than inside it: the ring has to stay readable,
 * and a 44pt target crowded against a moving tick is neither readable nor
 * reliably hittable. Play, pause and re-align live in the ring's centre — this
 * component is only the two jumps.
 *
 * Host only. The server rejects transport events from anyone else, so showing
 * these to a member would be offering a control that cannot work.
 */
export function PlayerControls({ disabled, onSeekBy }: PlayerControlsProps): React.JSX.Element {
  return (
    <View style={styles.row} pointerEvents="box-none">
      <Skip label="−15" hint="Back 15 seconds" disabled={disabled} onPress={() => onSeekBy(-15)} />
      <Skip label="+15" hint="Forward 15 seconds" disabled={disabled} onPress={() => onSeekBy(15)} />
    </View>
  );
}

function Skip({
  label,
  hint,
  disabled,
  onPress,
}: {
  label: string;
  hint: string;
  disabled: boolean;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.skip, pressed && styles.pressed, disabled && styles.faded]}>
      <Text style={styles.skipLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
    paddingHorizontal: space.xs,
  },
  skip: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: color.line,
  },
  skipLabel: { ...type.timecode, color: color.bone },
  pressed: { opacity: 0.7 },
  faded: { opacity: 0.35 },
});
