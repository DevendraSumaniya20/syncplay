/**
 * Mirror of the server's src/sockets/socket.events.ts. Keep the two in step —
 * this is the whole contract between app and server.
 */

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export interface Room {
  id: string;
  code: string;
  name: string;
  hostUserId: string;
  status: 'active' | 'ended';
  isPrivate: boolean;
  maxUsers: number;
  createdAt: string;
  updatedAt: string;
}

export interface Member {
  userId: string;
  name: string;
  avatarUrl: string | null;
  role: 'host' | 'member';
  isOnline: boolean;
  joinedAt: string;
  lastSeenAt: string;
}

export type TrackSource = 'youtube' | 'spotify' | 'other';

export interface Track {
  id: string;
  source: TrackSource;
  externalId: string;
  title: string;
  artist: string | null;
  artworkUrl: string | null;
  duration: number | null;
}

export interface PlaybackState {
  trackId: string | null;
  source: TrackSource | null;
  externalId: string | null;
  /** Seconds into the track at `serverTimestamp`. */
  position: number;
  isPlaying: boolean;
  /** Server epoch milliseconds. Never compare this to a raw local clock. */
  serverTimestamp: number;
}

export interface RoomState {
  room: Room;
  members: Member[];
  playback: PlaybackState | null;
  serverTime: number;
}

export interface SocketError {
  code: string;
  message: string;
}

export type SocketAck<T> = { ok: true; data: T } | { ok: false; error: SocketError };
