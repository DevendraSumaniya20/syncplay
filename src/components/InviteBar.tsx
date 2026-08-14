import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, font, radius, space } from '../theme';

interface InviteBarProps {
  code: string;
  onShare: () => void;
}

/**
 * Shown while nobody else has arrived. An empty room is an invitation to act,
 * so the code is the largest thing on screen at exactly the moment it is the
 * only thing that matters — not a caption under the room name.
 */
export function InviteBar({ code, onShare }: InviteBarProps): React.JSX.Element {
  return (
    <View style={styles.wrapper}>
      <Text style={styles.prompt}>You're the only one here</Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Room code ${code.split('').join(' ')}. Share it.`}
        onPress={onShare}
        style={({ pressed }) => [styles.codeRow, pressed && styles.pressed]}>
        <Text style={styles.code}>{code}</Text>
      </Pressable>

      <Text style={styles.hint}>Give this code to whoever is listening with you</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    paddingVertical: space.lg,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.panel,
    marginBottom: space.md,
  },
  prompt: {
    fontFamily: font.mono,
    fontSize: 10,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
    color: color.boneFaint,
  },
  codeRow: { paddingVertical: space.sm },
  code: {
    fontFamily: font.mono,
    fontSize: 34,
    letterSpacing: 8,
    // The trailing letter-space would otherwise push the code off centre.
    marginLeft: 8,
    color: color.amber,
  },
  hint: { fontFamily: font.sans, fontSize: 13, color: color.boneDim, textAlign: 'center' },
  pressed: { opacity: 0.7 },
});
