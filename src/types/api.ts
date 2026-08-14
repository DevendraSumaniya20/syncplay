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

/** Where two people stand. Incoming and outgoing are separate because the app
 *  draws Accept for one and Cancel for the other. */
export type FriendState = 'none' | 'friends' | 'incoming' | 'outgoing';

export interface Profile {
  id: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  followers: number;
  following: number;
  friends: number;
  isFollowing: boolean;
  isSelf: boolean;
  friendState: FriendState;
  createdAt: string;
}

export interface Self extends Profile {
  email: string;
  pendingFriendRequests: number;
}

export interface UserSearchResult {
  id: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  friendState: FriendState;
}

export interface FriendRequest {
  id: string;
  fromUserId: string;
  toUserId: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  message: string | null;
  createdAt: string;
  respondedAt: string | null;
  /** The other person, whichever direction this request runs. */
  user: { id: string; name: string; avatarUrl: string | null; bio: string | null };
}

export interface FriendSummary {
  id: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  friendsSince: string;
}

export interface DirectMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatarUrl: string | null;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface Conversation {
  id: string;
  /** The person on the other end — you already know who you are. */
  user: { id: string; name: string; avatarUrl: string | null };
  lastMessage: { body: string; senderId: string; createdAt: string } | null;
  unread: number;
  lastMessageAt: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  userId: string;
  userName: string;
  avatarUrl: string | null;
  body: string;
  kind: 'text' | 'reaction';
  /** Track position when sent, in seconds. Null if nothing was playing. */
  atPosition: number | null;
  createdAt: string;
}

export interface SocketError {
  code: string;
  message: string;
}

export type SocketAck<T> = { ok: true; data: T } | { ok: false; error: SocketError };
