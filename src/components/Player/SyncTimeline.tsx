import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { color, font, radius, space } from '../../theme';
import type { SyncStatus } from '../../hooks/usePlaybackSync';
import { formatTimecode } from '../../utils/time';

interface SyncTimelineProps {
  position: number;
  duration: number | null;
  driftMs: number;
  status: SyncStatus;
}

/**
 * The room's playhead, plus how far this device actually is from it.
 *
 * Every other music app draws a progress bar. The thing only this app can show
 * is whether you are genuinely hearing the same instant as everyone else — so
 * the drift readout sits inside the transport rather than hiding in a debug
 * screen. When locked, the marker sits under the playhead and reads IN SYNC.
 */
export function SyncTimeline({
  position,
  duration,
  driftMs,
  status,
}: SyncTimelineProps): React.JSX.Element {
  const progress = useMemo(() => {
    if (!duration || duration <= 0) return 0;
    return Math.min(1, Math.max(0, position / duration));
  }, [position, duration]);

  const readout = useMemo(() => {
    switch (status) {
      case 'locked':
        return { text: 'in sync', tone: color.amber };
      case 'drifting':
        return { text: `${driftMs > 0 ? 'behind' : 'ahead'} ${formatDrift(driftMs)}`, tone: color.boneDim };
      case 'correcting':
        return { text: 'catching up', tone: color.bone };
      default:
        return { text: 'paused', tone: color.boneFaint };
    }
  }, [status, driftMs]);

  return (
    <View style={styles.wrapper}>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${progress * 100}%` }]} />
        <View style={[styles.playhead, { left: `${progress * 100}%` }]} />
      </View>

      <View style={styles.row}>
        <Text style={styles.time}>{formatTimecode(position)}</Text>

        <View style={styles.readout}>
          <View
            style={[
              styles.lamp,
              { backgroundColor: status === 'locked' ? color.amber : color.boneFaint },
            ]}
          />
          <Text style={[styles.readoutText, { color: readout.tone }]}>{readout.text}</Text>
        </View>

        <Text style={styles.time}>{duration ? formatTimecode(duration) : '--:--'}</Text>
      </View>
    </View>
  );
}

function formatDrift(ms: number): string {
  const abs = Math.abs(ms);
  return abs >= 1000 ? `${(abs / 1000).toFixed(1)}s` : `${Math.round(abs)}ms`;
}

const PLAYHEAD = 10;

const styles = StyleSheet.create({
  wrapper: { width: '100%' },
  track: {
    height: 3,
    borderRadius: radius.pill,
    backgroundColor: color.line,
    justifyContent: 'center',
  },
  fill: {
    height: 3,
    borderRadius: radius.pill,
    backgroundColor: color.bone,
  },
  playhead: {
    position: 'absolute',
    width: PLAYHEAD,
    height: PLAYHEAD,
    borderRadius: PLAYHEAD / 2,
    marginLeft: -PLAYHEAD / 2,
    backgroundColor: color.amber,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.md,
  },
  time: {
    fontFamily: font.mono,
    fontSize: 12,
    letterSpacing: 1,
    color: color.boneDim,
    minWidth: 52,
  },
  readout: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  lamp: { width: 6, height: 6, borderRadius: 3 },
  readoutText: {
    fontFamily: font.mono,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
});
