import React from 'react';
import { StyleSheet, View } from 'react-native';

export type TabIconName = 'home' | 'create' | 'join' | 'recent' | 'messages' | 'profile';

interface TabIconProps {
  name: TabIconName;
  color: string;
}

const SIZE = 22;
const STROKE = 1.6;

/**
 * Five icons drawn from primitives rather than pulled from an icon font.
 *
 * A whole icon library for five glyphs is a large dependency and a native link
 * step for something the tab bar can draw itself. Keeping them here also keeps
 * them on the app's own terms: thin strokes, open circles, nothing filled —
 * the same language as the transport.
 */
export function TabIcon({ name, color }: TabIconProps): React.JSX.Element {
  switch (name) {
    // A room is a circle of people around one clock.
    case 'home':
      return (
        <View style={styles.box}>
          <View style={[styles.ring, { borderColor: color }]} />
          <View style={[styles.dot, { backgroundColor: color }]} />
        </View>
      );

    case 'create':
      return (
        <View style={styles.box}>
          <View style={[styles.barH, { backgroundColor: color }]} />
          <View style={[styles.barV, { backgroundColor: color }]} />
        </View>
      );

    // Two brackets: a code is something you step between.
    case 'join':
      return (
        <View style={styles.box}>
          <View style={[styles.bracket, styles.bracketLeft, { borderColor: color }]} />
          <View style={[styles.bracket, styles.bracketRight, { borderColor: color }]} />
        </View>
      );

    // A clock face with its hands at ten past.
    case 'recent':
      return (
        <View style={styles.box}>
          <View style={[styles.ring, { borderColor: color }]} />
          <View style={[styles.handMinute, { backgroundColor: color }]} />
          <View style={[styles.handHour, { backgroundColor: color }]} />
        </View>
      );

    // A speech bubble: rounded box with one corner pulled down into a tail.
    case 'messages':
      return (
        <View style={styles.box}>
          <View style={[styles.bubble, { borderColor: color }]} />
          <View style={[styles.bubbleTail, { borderTopColor: color }]} />
        </View>
      );

    case 'profile':
      return (
        <View style={styles.box}>
          <View style={[styles.head, { borderColor: color }]} />
          <View style={[styles.shoulders, { borderColor: color }]} />
        </View>
      );
  }
}

const styles = StyleSheet.create({
  box: {
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },

  ring: {
    position: 'absolute',
    width: SIZE - 3,
    height: SIZE - 3,
    borderRadius: (SIZE - 3) / 2,
    borderWidth: STROKE,
  },
  dot: { width: 4, height: 4, borderRadius: 2 },

  barH: { position: 'absolute', width: SIZE - 4, height: STROKE, borderRadius: STROKE },
  barV: { position: 'absolute', width: STROKE, height: SIZE - 4, borderRadius: STROKE },

  bracket: {
    position: 'absolute',
    width: 6,
    height: SIZE - 6,
    borderTopWidth: STROKE,
    borderBottomWidth: STROKE,
  },
  bracketLeft: { left: 2, borderLeftWidth: STROKE, borderTopLeftRadius: 2, borderBottomLeftRadius: 2 },
  bracketRight: {
    right: 2,
    borderRightWidth: STROKE,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },

  handMinute: {
    position: 'absolute',
    width: STROKE,
    height: 6,
    borderRadius: STROKE,
    top: SIZE / 2 - 6,
  },
  handHour: {
    position: 'absolute',
    width: 5,
    height: STROKE,
    borderRadius: STROKE,
    left: SIZE / 2,
  },

  bubble: {
    position: 'absolute',
    top: 2,
    width: SIZE - 3,
    height: SIZE - 8,
    borderRadius: 5,
    borderWidth: STROKE,
  },
  bubbleTail: {
    position: 'absolute',
    bottom: 1,
    left: 5,
    width: 0,
    height: 0,
    borderLeftWidth: 3,
    borderRightWidth: 3,
    borderTopWidth: 5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },

  head: {
    position: 'absolute',
    top: 2,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: STROKE,
  },
  shoulders: {
    position: 'absolute',
    bottom: 2,
    width: SIZE - 5,
    height: 9,
    borderTopLeftRadius: 9,
    borderTopRightRadius: 9,
    borderWidth: STROKE,
    borderBottomWidth: 0,
  },
});
