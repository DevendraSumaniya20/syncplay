import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { color, radius, space, type } from '../../theme';

/**
 * Errors state what happened and what to do next. They do not apologise and
 * they are never vague — a banner that says "Something went wrong" wastes the
 * one moment the person is actually reading.
 */
export function Banner({ message }: { message: string }): React.JSX.Element {
  return (
    <View accessibilityRole="alert" style={styles.banner}>
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: radius.sm,
    // The edge is the icon — a warning glyph beside it would say the same thing twice.
    borderLeftWidth: 3,
    borderLeftColor: color.alert,
    backgroundColor: color.panel,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    marginBottom: space.md,
  },
  text: { ...type.body, fontSize: 14, lineHeight: 20, color: color.bone },
});
