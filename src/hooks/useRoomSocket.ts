import { useEffect } from 'react';
import { AppState } from 'react-native';
import { HEARTBEAT_INTERVAL_MS } from '../config';
import {
  getSocket,
  measureClockOffset,
  requestSync,
  startClockSync,
} from '../services/socket/socket';
import { useAuthStore } from '../store/auth';
import { useRoomStore } from '../store/room';
import type { Member, PlaybackState, RoomState, Track } from '../types/api';

/**
 * Wires every server event for one room into the store, and keeps the room
 * honest across the two things that break sync in practice: losing the network,
 * and the OS suspending the app.
 */
export function useRoomSocket(roomId: string | null): void {
  const store = useRoomStore();

  useEffect(() => {
    const socket = getSocket();
    if (!socket || !roomId) return;

    const onState = (state: RoomState) => store.applyRoomState(state);
    const onPlayback = (playback: PlaybackState) => store.applyPlayback(playback);
    const onTrackChanged = (payload: { playback: PlaybackState; track: Track }) =>
      store.applyTrackChange(payload);
    const onJoined = ({ member }: { member: Member }) => store.memberJoined(member);
    const onLeft = ({ userId }: { userId: string }) => store.memberLeft(userId);
    const onOnline = ({ userId }: { userId: string }) => store.setMemberOnline(userId, true);
    const onOffline = ({ userId, lastSeenAt }: { userId: string; lastSeenAt: string }) =>
      store.setMemberOnline(userId, false, lastSeenAt);
    const onHostChanged = ({ hostUserId }: { hostUserId: string }) => store.setHost(hostUserId);
    const onEnded = () => store.roomEnded('The host ended this room');

    // The socket outlived its access token. Refresh and reopen it, then pull
    // the room state the reconnected socket missed.
    const onError = (payload: { code: string }) => {
      if (payload?.code !== 'TOKEN_EXPIRED') return;
      void useAuthStore
        .getState()
        .reauthenticateSocket()
        .then(() => requestSync(roomId).then(store.applyRoomState))
        .catch(() => undefined);
    };

    socket.on('room:state', onState);
    socket.on('room:sync', onPlayback);
    socket.on('playback:play', onPlayback);
    socket.on('playback:pause', onPlayback);
    socket.on('playback:seek', onPlayback);
    socket.on('playback:track-changed', onTrackChanged);
    socket.on('room:user-joined', onJoined);
    socket.on('room:user-left', onLeft);
    socket.on('room:user-online', onOnline);
    socket.on('room:user-offline', onOffline);
    socket.on('room:host-changed', onHostChanged);
    socket.on('room:ended', onEnded);
    socket.on('room:error', onError);

    // A reconnect gives us a new socket session — re-announce presence and pull
    // the authoritative state rather than trusting what is on screen.
    const onReconnect = () => {
      void measureClockOffset().then(() => requestSync(roomId).then(store.applyRoomState));
    };
    socket.io.on('reconnect', onReconnect);

    const stopClockSync = startClockSync();

    const heartbeat = setInterval(() => {
      socket.emit('room:heartbeat', { roomId });
    }, HEARTBEAT_INTERVAL_MS);

    // Returning from the background means the device clock may have moved and
    // the room certainly has. Re-measure, then re-sync.
    const appStateSub = AppState.addEventListener('change', next => {
      if (next !== 'active') return;
      void measureClockOffset().then(() =>
        requestSync(roomId).then(store.applyRoomState).catch(() => undefined),
      );
    });

    return () => {
      socket.off('room:state', onState);
      socket.off('room:sync', onPlayback);
      socket.off('playback:play', onPlayback);
      socket.off('playback:pause', onPlayback);
      socket.off('playback:seek', onPlayback);
      socket.off('playback:track-changed', onTrackChanged);
      socket.off('room:user-joined', onJoined);
      socket.off('room:user-left', onLeft);
      socket.off('room:user-online', onOnline);
      socket.off('room:user-offline', onOffline);
      socket.off('room:host-changed', onHostChanged);
      socket.off('room:ended', onEnded);
      socket.off('room:error', onError);
      socket.io.off('reconnect', onReconnect);
      stopClockSync();
      clearInterval(heartbeat);
      appStateSub.remove();
    };
    // The store's actions are stable zustand references.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);
}
