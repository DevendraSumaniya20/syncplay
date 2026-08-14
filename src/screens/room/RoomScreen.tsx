import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import type { YoutubeIframeRef } from 'react-native-youtube-iframe';
import { InviteBar } from '../../components/InviteBar';
import { MemberList } from '../../components/MemberList';
import { RoomHeader } from '../../components/RoomHeader';
import { TrackInfo } from '../../components/TrackInfo';
import { PhaseRing } from '../../components/Player/PhaseRing';
import { PlayerControls } from '../../components/Player/PlayerControls';
import { TrackPickerSheet } from '../../components/Player/TrackPickerSheet';
import { YouTubeStage } from '../../components/Player/YouTubeStage';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Screen } from '../../components/ui/Screen';
import { useRoomSocket } from '../../hooks/useRoomSocket';
import { expectedPosition, usePlaybackSync, useHardResync } from '../../hooks/usePlaybackSync';
import { errorMessage } from '../../services/api/client';
import { getCurrentTrack } from '../../services/api/rooms';
import { joinRoom, leaveRoom, request } from '../../services/socket/socket';
import { useAuthStore } from '../../store/auth';
import { useRoomStore } from '../../store/room';
import { color, space, type } from '../../theme';
import { rememberRoom } from '../../services/storage';
import type { AppStackParamList } from '../../app/navigation/types';

type Props = NativeStackScreenProps<AppStackParamList, 'Room'>;

export function RoomScreen({ navigation, route }: Props): React.JSX.Element {
  const { code } = route.params;
  const { width } = useWindowDimensions();

  const user = useAuthStore(state => state.user);
  const { room, members, playback, track, endedReason, applyRoomState, applyTrackChange, reset } =
    useRoomStore();

  const playerRef = useRef<YoutubeIframeRef>(null);
  const [playerReady, setPlayerReady] = useState(false);
  const [joining, setJoining] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const isHost = Boolean(room && user && room.hostUserId === user.id);

  useRoomSocket(room?.id ?? null);

  const { displayPosition, driftMs, status } = usePlaybackSync(playback, playerRef, playerReady);
  const resync = useHardResync(playback, playerRef, playerReady);

  // Join once, then pull the track metadata — the playback state carries ids,
  // not a title, and the screen should never show a blank header.
  useEffect(() => {
    let cancelled = false;

    const enter = async (): Promise<void> => {
      try {
        const state = await joinRoom(code);
        if (cancelled) return;
        applyRoomState(state);

        // Recorded only after the server accepts the join, so the Recent tab
        // never offers a room this device was refused.
        void rememberRoom({ code: state.room.code, name: state.room.name });

        const current = await getCurrentTrack(state.room.id);
        if (cancelled || !current.track || !current.playback) return;
        applyTrackChange({ track: current.track, playback: current.playback });
      } catch (err) {
        if (!cancelled) setError(errorMessage(err, 'Could not join this room'));
      } finally {
        if (!cancelled) setJoining(false);
      }
    };

    void enter();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  useEffect(() => reset, [reset]);

  const emit = useCallback(
    async (event: string, payload: Record<string, unknown>): Promise<void> => {
      if (!room) return;
      try {
        await request(event, { roomId: room.id, ...payload });
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'That did not go through');
      }
    },
    [room],
  );

  const togglePlayback = useCallback(async () => {
    if (!playback) return;
    // Report where this player actually is, so the room resumes from the
    // host's real position rather than a stale one.
    const actual = await playerRef.current?.getCurrentTime().catch(() => undefined);
    const position = actual ?? expectedPosition(playback);
    await emit(playback.isPlaying ? 'playback:pause' : 'playback:play', { position });
  }, [emit, playback]);

  const seekBy = useCallback(
    async (delta: number) => {
      if (!playback) return;
      const next = Math.max(0, expectedPosition(playback) + delta);
      await emit('playback:seek', { position: next });
    },
    [emit, playback],
  );

  const changeTrack = useCallback(
    async (input: { externalId: string; title: string; artist?: string }) => {
      if (!room) return;
      // No duration here on purpose: the player still holds the *previous*
      // video, so asking it now records the wrong length. The real duration is
      // reported once the new video is ready (see reportDuration below).
      await request('playback:change-track', {
        roomId: room.id,
        track: { source: 'youtube', ...input },
        autoplay: true,
      });
    },
    [room],
  );

  /**
   * Tells the room how long the loaded video actually is. Only the host does
   * this — it writes room state, and the server rejects it from anyone else.
   */
  const reportDuration = useCallback(async () => {
    if (!room || !isHost || !playback?.trackId) return;
    try {
      const duration = await playerRef.current?.getDuration();
      if (!duration || duration <= 0) return;
      await request('playback:report-duration', {
        roomId: room.id,
        trackId: playback.trackId,
        duration,
      });
    } catch {
      // A missing duration costs a progress bar, not playback. Not worth an alert.
    }
  }, [isHost, playback?.trackId, room]);

  const share = useCallback(() => {
    if (!room) return;
    void Share.share({
      message: `Listen with me on SyncPlay — room code ${room.code}`,
    });
  }, [room]);

  const exit = useCallback(async () => {
    if (room && !isHost) await leaveRoom(room.id).catch(() => undefined);
    // Tabs is the only thing under a room, so popping to the root lands there
    // on whichever tab was last open.
    navigation.popToTop();
  }, [isHost, navigation, room]);

  if (joining) {
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator color={color.you} />
          <Text style={styles.joining}>Joining {code}</Text>
        </View>
      </Screen>
    );
  }

  if (!room) {
    return (
      <Screen>
        <View style={styles.center}>
          {error ? <Banner message={error} /> : null}
          <Button label="Back to rooms" variant="secondary" onPress={() => navigation.goBack()} />
        </View>
      </Screen>
    );
  }

  const stageWidth = width - space.lg * 2;
  // Floors at 240 so the instrument survives a 320px screen with the skip
  // circles still clear of it.
  const ringSize = Math.max(240, Math.min(300, stageWidth - 72));
  const videoId = playback?.source === 'youtube' ? playback.externalId : null;

  return (
    <Screen>
      <RoomHeader
        name={room.name}
        code={room.code}
        isLive={Boolean(playback?.isPlaying)}
        onBack={() => void exit()}
        onShare={share}
      />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {endedReason ? <Banner message={endedReason} /> : null}
        {error ? <Banner message={error} /> : null}
        {members.length < 2 ? <InviteBar code={room.code} onShare={share} /> : null}

        {videoId ? (
          <YouTubeStage
            ref={playerRef}
            videoId={videoId}
            playing={Boolean(playback?.isPlaying)}
            width={stageWidth}
            onReady={() => {
              setPlayerReady(true);
              resync();
              void reportDuration();
            }}
            onChangeState={state => {
              // A newly loaded video reports its length the moment it starts;
              // onReady does not fire again when only the videoId changes.
              if (state === 'playing') void reportDuration();

              // The player finishing on its own is not a room decision — the
              // host's next action is what moves everyone.
              if (state === 'ended' && isHost) void emit('playback:pause', { position: 0 });
            }}
          />
        ) : (
          <View style={[styles.emptyStage, { width: stageWidth, height: (stageWidth * 9) / 16 }]}>
            <Text style={styles.emptyStageText}>No track loaded</Text>
          </View>
        )}

        <View style={styles.info}>
          <TrackInfo track={track} isHost={isHost} />
        </View>

        <View style={styles.transport}>
          {/*
            The skip circles sit behind the ring in the layout and either side
            of it on screen, so the ring keeps the centre of the transport and
            the two jumps stay a thumb's width from its edge.
          */}
          {isHost ? (
            <View style={styles.skipRow} pointerEvents="box-none">
              <PlayerControls
                disabled={!playback?.trackId}
                onSeekBy={seconds => void seekBy(seconds)}
              />
            </View>
          ) : null}

          <PhaseRing
            position={displayPosition}
            duration={track?.duration ?? null}
            driftMs={driftMs}
            status={status}
            isPlaying={Boolean(playback?.isPlaying)}
            isHost={isHost}
            disabled={!playback?.trackId}
            size={ringSize}
            onPress={() => (isHost ? void togglePlayback() : resync())}
          />

          {isHost ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setPickerOpen(true)}
              style={({ pressed }) => [styles.changeTrack, pressed && styles.pressed]}>
              <Text style={styles.changeTrackLabel}>
                {track ? 'Change track' : 'Choose a track'}
              </Text>
            </Pressable>
          ) : null}
        </View>

        <MemberList members={members} currentUserId={user?.id ?? null} />
      </ScrollView>

      <TrackPickerSheet
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSubmit={changeTrack}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md },
  joining: { ...type.label, fontSize: 12, color: color.boneDim },
  scroll: { paddingBottom: space.xxl },
  emptyStage: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.panel,
  },
  emptyStageText: { ...type.label, color: color.boneFaint },
  info: { paddingTop: space.xl },
  transport: { paddingTop: space.xl, gap: space.lg, alignItems: 'center' },
  skipRow: {
    position: 'absolute',
    top: space.xl + 92,
    left: 0,
    right: 0,
    zIndex: 1,
  },
  changeTrack: { paddingVertical: space.sm, paddingHorizontal: space.md },
  changeTrackLabel: { ...type.label, color: color.you },
  pressed: { opacity: 0.6 },
});
