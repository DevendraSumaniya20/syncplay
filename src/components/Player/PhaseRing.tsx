import React, { useEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { color, motion, space, type } from '../../theme';
import type { SyncStatus } from '../../hooks/usePlaybackSync';
import { formatTimecode } from '../../utils/time';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface PhaseRingProps {
  /** Where the room is, in seconds. */
  position: number;
  duration: number | null;
  /** Signed: positive means this device is behind the room. */
  driftMs: number;
  status: SyncStatus;
  isPlaying: boolean;
  /** The host gets play/pause; everyone else gets re-align. */
  isHost: boolean;
  disabled: boolean;
  size: number;
  onPress: () => void;
}

const STROKE = 3;
/** Drift beyond this pins to the edge — past two seconds it stops feeling shared. */
const DRIFT_LIMIT_S = 2;
const MAX_SWING_DEG = 30;

/**
 * The transport, and the one thing only this app can show.
 *
 * Outer arc: where the room is in the track. Inner ring: where this device is
 * relative to the room, as an angle. Twelve o'clock is the room's playhead, so
 * being in sync is a visual collapse — your warm mark lands on the room's mark
 * and the two read as one.
 *
 * A straight bar cannot do this. Showing two playheads on a 350px timeline
 * means either lying about the scale, where 400ms is sub-pixel, or breaking the
 * timeline's own units. The ring keeps real track units on the arc and gives
 * drift its own axis, so both can be honest at once.
 *
 * Only this device's tick is drawn. The server broadcasts one clock for the
 * room, not a reading per listener, so a tick for anyone else would be invented.
 */
export function PhaseRing({
  position,
  duration,
  driftMs,
  status,
  isPlaying,
  isHost,
  disabled,
  size,
  onPress,
}: PhaseRingProps): React.JSX.Element {
  const reduceMotion = useReduceMotion();

  const radius = (size - STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  const innerRadius = radius - 14;

  const progress = duration && duration > 0 ? Math.min(1, Math.max(0, position / duration)) : 0;

  // Clamped, then scaled: the ring spends its whole resolution on the range a
  // listener can actually hear rather than wasting it on drift nobody notices.
  const angle = useMemo(() => {
    const clamped = Math.max(-1, Math.min(1, driftMs / 1000 / DRIFT_LIMIT_S));
    return clamped * MAX_SWING_DEG;
  }, [driftMs]);

  const animatedAngle = useRef(new Animated.Value(angle)).current;
  const breath = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduceMotion) {
      animatedAngle.setValue(angle);
      return;
    }
    Animated.timing(animatedAngle, {
      toValue: angle,
      duration: status === 'correcting' ? motion.correctionMs : motion.driftMs,
      easing: Easing.bezier(0.2, 0.8, 0.2, 1),
      useNativeDriver: true,
    }).start();
  }, [angle, animatedAngle, reduceMotion, status]);

  // The only ambient motion in the app, and it means one thing: this is live.
  useEffect(() => {
    if (!isPlaying || reduceMotion) {
      breath.stopAnimation();
      breath.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, {
          toValue: 0.65,
          duration: motion.breathMs / 2,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(breath, {
          toValue: 1,
          duration: motion.breathMs / 2,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [breath, isPlaying, reduceMotion]);

  const readout = statusReadout(status, driftMs);
  const tickRotation = animatedAngle.interpolate({
    inputRange: [-MAX_SWING_DEG, MAX_SWING_DEG],
    outputRange: [`-${MAX_SWING_DEG}deg`, `${MAX_SWING_DEG}deg`],
  });

  return (
    <View style={styles.wrapper}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          {/* Outer arc — the track. Rotated so it fills from twelve o'clock. */}
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color.line}
            strokeWidth={STROKE}
            fill="none"
          />
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color.room}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${circumference}`}
            strokeDashoffset={circumference * (1 - progress)}
            opacity={breath}
            fill="none"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />

          {/* Inner ring — the axis the drift tick travels along. */}
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={innerRadius}
            stroke={color.line}
            strokeWidth={1}
            fill="none"
          />
        </Svg>

        {/* The room's mark: fixed at twelve o'clock, because the room is what everything is measured against. */}
        <View style={[styles.markLayer, { top: size / 2 - innerRadius - 3 }]}>
          <View style={styles.roomMark} />
        </View>

        {/* This device. Drawn last so a locked tick covers the room's mark rather than hiding behind it. */}
        <Animated.View
          style={[
            styles.tickLayer,
            { width: size, height: size, transform: [{ rotate: tickRotation }] },
          ]}>
          <View style={[styles.youTick, { marginTop: size / 2 - innerRadius - 4.5 }]} />
        </Animated.View>

        <View style={styles.centre}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={controlLabel(isHost, isPlaying)}
            accessibilityHint={`${readout.text}. ${formatTimecode(position)}${
              duration ? ` of ${formatTimecode(duration)}` : ''
            }.`}
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={onPress}
            style={({ pressed }) => [
              styles.control,
              isHost ? styles.controlHost : styles.controlMember,
              pressed && styles.pressed,
              disabled && styles.controlDisabled,
            ]}>
            <Text style={[styles.glyph, isHost ? styles.glyphHost : styles.glyphMember]}>
              {isHost ? (isPlaying ? '❚❚' : '▶') : '⟲'}
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.times}>
        <Text style={styles.timecode}>{formatTimecode(position)}</Text>
        <Text style={styles.timecode}>{duration ? formatTimecode(duration) : '--:--'}</Text>
      </View>

      <Text style={[styles.readout, { color: readout.tone }]}>{readout.text}</Text>
    </View>
  );
}

function controlLabel(isHost: boolean, isPlaying: boolean): string {
  if (!isHost) return 'Re-align with the room';
  return isPlaying ? 'Pause for everyone' : 'Play for everyone';
}

function statusReadout(status: SyncStatus, driftMs: number): { text: string; tone: string } {
  switch (status) {
    case 'locked':
      return { text: 'in sync', tone: color.room };
    case 'drifting':
      return {
        text: `${driftMs > 0 ? 'behind' : 'ahead'} ${formatDrift(driftMs)}`,
        tone: color.boneDim,
      };
    case 'correcting':
      return { text: 'catching up', tone: color.you };
    default:
      return { text: 'paused', tone: color.boneFaint };
  }
}

function formatDrift(ms: number): string {
  const abs = Math.abs(ms);
  return abs >= 1000 ? `${(abs / 1000).toFixed(1)}s` : `${Math.round(abs)}ms`;
}

/** Position carries the information, so removing the movement costs nothing. */
function useReduceMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);

  useEffect(() => {
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (!cancelled) setReduced(value);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, []);

  return reduced;
}

const styles = StyleSheet.create({
  wrapper: { alignItems: 'center' },

  markLayer: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  roomMark: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: color.room, opacity: 0.7 },

  tickLayer: { position: 'absolute', alignItems: 'center' },
  youTick: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.you },

  centre: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  control: {
    width: 92,
    height: 92,
    borderRadius: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlHost: { backgroundColor: color.you },
  controlMember: { backgroundColor: color.panelRaised, borderWidth: 1, borderColor: color.line },
  controlDisabled: { opacity: 0.35 },
  glyph: { fontFamily: type.body.fontFamily, fontSize: 24 },
  glyphHost: { color: color.ink },
  glyphMember: { color: color.you, fontSize: 28 },
  pressed: { opacity: 0.75 },

  times: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
    marginTop: space.md,
  },
  timecode: { ...type.timecode, color: color.boneDim },

  readout: { ...type.label, marginTop: space.sm },
});
