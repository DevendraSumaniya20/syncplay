import type { MemberDTO, RoomDTO } from '../modules/rooms/room.service';

/**
 * Wire contract between app and server. Kept in one file so the React Native
 * client can mirror it verbatim.
 */

export interface PlaybackStateDTO {
  trackId: string | null;
  source: 'youtube' | 'spotify' | 'other' | null;
  externalId: string | null;
  /** Seconds into the track at `serverTimestamp`. */
  position: number;
  isPlaying: boolean;
  /** Server epoch milliseconds the position was measured at. */
  serverTimestamp: number;
}

export interface RoomStatePayload {
  room: RoomDTO;
  members: MemberDTO[];
  playback: PlaybackStateDTO | null;
  /** Lets a client refresh its clock offset on every state message. */
  serverTime: number;
}

export interface SocketErrorPayload {
  code: string;
  message: string;
}

export interface TrackDTO {
  id: string;
  source: 'youtube' | 'spotify' | 'other';
  externalId: string;
  title: string;
  artist: string | null;
  artworkUrl: string | null;
  duration: number | null;
}

export interface ClientToServerEvents {
  'room:join': (payload: { code: string }, ack?: Ack<RoomStatePayload>) => void;
  'room:leave': (payload: { roomId: string }, ack?: Ack<{ ok: true }>) => void;
  'room:sync-request': (payload: { roomId: string }, ack?: Ack<RoomStatePayload>) => void;
  'room:heartbeat': (payload: { roomId: string }) => void;
  'time:ping': (clientSentAt: number, ack?: (payload: TimePongPayload) => void) => void;

  'playback:play': (payload: { roomId: string; position?: number }, ack?: Ack<PlaybackStateDTO>) => void;
  'playback:pause': (payload: { roomId: string; position?: number }, ack?: Ack<PlaybackStateDTO>) => void;
  'playback:seek': (payload: { roomId: string; position: number }, ack?: Ack<PlaybackStateDTO>) => void;
  'playback:change-track': (
    payload: { roomId: string; track: Omit<TrackDTO, 'id'>; autoplay?: boolean },
    ack?: Ack<{ playback: PlaybackStateDTO; track: TrackDTO }>,
  ) => void;
  /** Host reports the loaded video's real length; not known at change-track time. */
  'playback:report-duration': (
    payload: { roomId: string; trackId: string; duration: number },
    ack?: Ack<PlaybackStateDTO | null>,
  ) => void;
}

export interface ServerToClientEvents {
  'room:state': (payload: RoomStatePayload) => void;
  'room:user-joined': (payload: { roomId: string; member: MemberDTO }) => void;
  'room:user-left': (payload: { roomId: string; userId: string }) => void;
  'room:user-online': (payload: { roomId: string; userId: string }) => void;
  'room:user-offline': (payload: { roomId: string; userId: string; lastSeenAt: string }) => void;
  'room:host-changed': (payload: { roomId: string; hostUserId: string }) => void;
  'room:ended': (payload: { roomId: string }) => void;
  'room:error': (payload: SocketErrorPayload) => void;
  'time:pong': (payload: TimePongPayload) => void;

  'playback:play': (payload: PlaybackStateDTO) => void;
  'playback:pause': (payload: PlaybackStateDTO) => void;
  'playback:seek': (payload: PlaybackStateDTO) => void;
  'playback:track-changed': (payload: { playback: PlaybackStateDTO; track: TrackDTO }) => void;
  /** Periodic drift-correction beacon. Not a command — clients decide how to converge. */
  'room:sync': (payload: PlaybackStateDTO) => void;
}

export interface TimePongPayload {
  clientSentAt: number;
  serverTime: number;
}

/** Socket.IO acknowledgement — a single response back to the emitting client. */
export type Ack<T> = (response: { ok: true; data: T } | { ok: false; error: SocketErrorPayload }) => void;

// eslint-disable-next-line @typescript-eslint/no-empty-interface
export interface InterServerEvents {}

export interface SocketData {
  roomId?: string;
  /**
   * Mirrored into `data` because remote sockets (fetched through the Redis
   * adapter from another instance) expose `data` and nothing else — removing a
   * kicked member's sockets has to work across instances.
   */
  userId?: string;
  /** Access-token expiry, epoch ms. A socket must not outlive its token. */
  tokenExpiresAt?: number;
}

export const roomChannel = (roomId: string): string => `room:${roomId}`;
