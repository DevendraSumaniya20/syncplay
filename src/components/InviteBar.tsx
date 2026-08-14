import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, radius, space, type } from '../theme';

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
      <Text style={styles.prompt}>Nobody else is here yet</Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Room code ${code.split('').join(' ')}. Share it.`}
        onPress={onShare}
        style={({ pressed }) => [styles.codeRow, pressed && styles.pressed]}>
        <Text style={styles.code}>{code}</Text>
      </Pressable>

      <Text style={styles.hint}>Send this code to whoever is listening with you</Text>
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
  prompt: { ...type.label, fontSize: 10, letterSpacing: 1.8, color: color.boneFaint },
  codeRow: { paddingVertical: space.sm },
  code: {
    ...type.code,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: 8,
    // The trailing letter-space would otherwise push the code off centre.
    marginLeft: 8,
    color: color.bone,
  },
  hint: { ...type.body, fontSize: 13, color: color.boneDim, textAlign: 'center' },
  pressed: { opacity: 0.7 },
});
