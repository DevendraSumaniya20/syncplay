import { create } from 'zustand';
import type { Member, PlaybackState, Room, RoomState, Track } from '../types/api';

interface RoomStore {
  room: Room | null;
  members: Member[];
  playback: PlaybackState | null;
  track: Track | null;
  /** Set when the room is closed by its host, so the screen can explain itself. */
  endedReason: string | null;

  applyRoomState: (state: RoomState) => void;
  applyPlayback: (playback: PlaybackState) => void;
  applyTrackChange: (payload: { playback: PlaybackState; track: Track }) => void;

  memberJoined: (member: Member) => void;
  memberLeft: (userId: string) => void;
  setMemberOnline: (userId: string, isOnline: boolean, lastSeenAt?: string) => void;
  setHost: (hostUserId: string) => void;

  roomEnded: (reason: string) => void;
  reset: () => void;
}

export const useRoomStore = create<RoomStore>(set => ({
  room: null,
  members: [],
  playback: null,
  track: null,
  endedReason: null,

  applyRoomState: state =>
    set({
      room: state.room,
      members: state.members,
      playback: state.playback,
      endedReason: null,
    }),

  applyPlayback: playback => set({ playback }),

  applyTrackChange: ({ playback, track }) => set({ playback, track }),

  memberJoined: member =>
    set(current => ({
      members: current.members.some(m => m.userId === member.userId)
        ? current.members.map(m => (m.userId === member.userId ? member : m))
        : [...current.members, member],
    })),

  memberLeft: userId =>
    set(current => ({ members: current.members.filter(m => m.userId !== userId) })),

  setMemberOnline: (userId, isOnline, lastSeenAt) =>
    set(current => ({
      members: current.members.map(m =>
        m.userId === userId ? { ...m, isOnline, lastSeenAt: lastSeenAt ?? m.lastSeenAt } : m,
      ),
    })),

  setHost: hostUserId =>
    set(current => ({
      room: current.room ? { ...current.room, hostUserId } : current.room,
      members: current.members.map(m => ({
        ...m,
        role: m.userId === hostUserId ? 'host' : 'member',
      })),
    })),

  roomEnded: reason => set({ endedReason: reason, playback: null }),

  reset: () => set({ room: null, members: [], playback: null, track: null, endedReason: null }),
}));
