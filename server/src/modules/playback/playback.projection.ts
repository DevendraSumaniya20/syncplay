import type { PlaybackStateDTO } from '../../sockets/socket.events';

/**
 * Pure playback clock math — no database, no Redis, no sockets. The whole
 * product rests on this arithmetic being right, so it stays independently
 * testable and free of infrastructure imports.
 *
 * Playback state is a *clock reading*, not a stream: at server time
 * `serverTimestamp` the track was at `position` seconds and `isPlaying`.
 * Clients derive their own current position from that pair, which is why the
 * server never pushes position updates at frame rate (PRD §9).
 */

export interface StoredPlaybackState extends PlaybackStateDTO {
  /** Cached alongside the state so seeks can be clamped without a DB read. */
  duration: number | null;
}

export function emptyState(now = Date.now()): StoredPlaybackState {
  return {
    trackId: null,
    source: null,
    externalId: null,
    position: 0,
    isPlaying: false,
    serverTimestamp: now,
    duration: null,
  };
}

/**
 * Advances a stored state to `now`. A playing track's position moves with the
 * wall clock; a paused one does not. This is what every client receives, so a
 * late joiner lands at the current position rather than where playback started.
 */
export function projectState(state: StoredPlaybackState, now = Date.now()): StoredPlaybackState {
  if (!state.isPlaying) return { ...state, serverTimestamp: now };

  // Math.max guards against a backwards clock step (NTP correction): playback
  // may stall for a tick, but it must never rewind under everyone.
  const elapsedSeconds = Math.max(0, (now - state.serverTimestamp) / 1000);
  const position = state.position + elapsedSeconds;

  // A track that ran past its end is finished, not infinitely playing.
  if (state.duration !== null && position >= state.duration) {
    return { ...state, position: state.duration, isPlaying: false, serverTimestamp: now };
  }

  return { ...state, position, serverTimestamp: now };
}

/**
 * The host reports where its own player actually is. That value is
 * authoritative for the room, but it is still client input — clamp it to the
 * known track length so one misbehaving client cannot park the room past the
 * end of the song.
 */
export function clampPosition(state: StoredPlaybackState, position: number): number {
  const floored = Math.max(0, position);
  if (state.duration === null) return floored;
  return Math.min(floored, state.duration);
}

export function toPlaybackDTO(state: StoredPlaybackState): PlaybackStateDTO {
  return {
    trackId: state.trackId,
    source: state.source,
    externalId: state.externalId,
    position: Number(state.position.toFixed(3)),
    isPlaying: state.isPlaying,
    serverTimestamp: state.serverTimestamp,
  };
}
