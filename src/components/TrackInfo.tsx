import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { color, font, space } from '../theme';
import type { Track } from '../types/api';

/**
 * The one place the sans face is allowed to be large. Everything else in this
 * app is mono — the title is the human thing on a screen full of instruments.
 */
export function TrackInfo({ track }: { track: Track | null }): React.JSX.Element {
  if (!track) {
    return (
      <View style={styles.wrapper}>
        <Text style={styles.emptyTitle}>Nothing queued</Text>
        <Text style={styles.artist}>The host picks what plays</Text>
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      <Text style={styles.title} numberOfLines={2}>
        {track.title}
      </Text>
      <Text style={styles.artist} numberOfLines={1}>
        {track.artist ?? 'Unknown artist'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: space.lg },
  title: {
    fontFamily: font.sansMedium,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '600',
    color: color.bone,
    letterSpacing: -0.4,
  },
  emptyTitle: {
    fontFamily: font.sansMedium,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '600',
    color: color.boneFaint,
    letterSpacing: -0.4,
  },
  artist: {
    marginTop: space.xs,
    fontFamily: font.sans,
    fontSize: 15,
    color: color.boneDim,
  },
});
