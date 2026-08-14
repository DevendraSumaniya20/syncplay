import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { color, space, type } from '../theme';
import type { Track } from '../types/api';

/**
 * The one place the display face is allowed to be large. Everything around it
 * is mono — the title is the human thing on a screen full of instruments.
 */
export function TrackInfo({
  track,
  isHost = false,
}: {
  track: Track | null;
  isHost?: boolean;
}): React.JSX.Element {
  // An empty screen is an invitation to act — but only for the person who can
  // act on it. Telling a member to pick something would be a dead end.
  if (!track) {
    return (
      <View style={styles.wrapper}>
        <Text style={styles.emptyTitle}>{isHost ? 'Pick something to play' : 'Nothing playing'}</Text>
        <Text style={styles.artist}>
          {isHost
            ? 'Everyone here will hear it from the same second'
            : 'The host has not started anything yet'}
        </Text>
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
  title: { ...type.title, fontSize: 26, lineHeight: 32, color: color.bone },
  emptyTitle: { ...type.title, fontSize: 26, lineHeight: 32, color: color.boneFaint },
  artist: { marginTop: space.xs, ...type.body, color: color.boneDim },
});
