import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { avatarSource } from '../../services/api/users';
import { color, type } from '../../theme';

interface AvatarProps {
  name: string;
  avatarUrl: string | null;
  size?: number;
  /** Warm ring for this device's own user, matching the ring's legend. */
  isSelf?: boolean;
}

/**
 * A picture if there is one, an initial if there is not.
 *
 * The fallback is a letter rather than a generic silhouette because a member
 * list of identical silhouettes tells you nothing, while a column of distinct
 * letters is scannable.
 */
export function Avatar({
  name,
  avatarUrl,
  size = 40,
  isSelf = false,
}: AvatarProps): React.JSX.Element {
  const source = avatarSource(avatarUrl);
  const frame = {
    width: size,
    height: size,
    borderRadius: size / 2,
    borderColor: isSelf ? color.you : color.line,
  };

  if (source) {
    return <Image source={source} style={[styles.base, frame]} accessibilityIgnoresInvertColors />;
  }

  return (
    <View style={[styles.base, styles.fallback, frame]}>
      <Text style={[styles.initial, { fontSize: size * 0.4 }]}>
        {(name.trim().charAt(0) || '?').toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { borderWidth: 1, backgroundColor: color.panelRaised },
  fallback: { alignItems: 'center', justifyContent: 'center' },
  initial: { ...type.title, color: color.boneDim },
});
