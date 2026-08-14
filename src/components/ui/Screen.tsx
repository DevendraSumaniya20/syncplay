import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { color, space } from '../../theme';

interface ScreenProps {
  children: React.ReactNode;
  edges?: readonly Edge[];
  padded?: boolean;
  /**
   * Set on any screen inside the bottom tabs. The tab bar already grows by the
   * bottom inset, so a screen that reserves it too leaves a band of empty space
   * above the bar — the inset gets counted once, by whichever component sits
   * closest to the system bar.
   */
  inTabs?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Screen({
  children,
  edges,
  padded = true,
  inTabs = false,
  style,
}: ScreenProps): React.JSX.Element {
  const resolvedEdges: readonly Edge[] = edges ?? (inTabs ? ['top'] : ['top', 'bottom']);

  return (
    <SafeAreaView style={styles.safe} edges={resolvedEdges}>
      <View style={[styles.body, padded && styles.padded, style]}>{children}</View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.ink },
  body: { flex: 1 },
  padded: { paddingHorizontal: space.lg },
});
