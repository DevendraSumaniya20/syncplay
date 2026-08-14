import { useRoomStore } from '../src/store/room';
import type { Member, Room, RoomState } from '../src/types/api';

const member = (overrides: Partial<Member> = {}): Member => ({
  userId: 'user-1',
  name: 'Devendra',
  avatarUrl: null,
  role: 'member',
  isOnline: true,
  joinedAt: '2026-08-13T00:00:00.000Z',
  lastSeenAt: '2026-08-13T00:00:00.000Z',
  ...overrides,
});

const room: Room = {
  id: 'room-1',
  code: 'VJUBTX',
  name: 'Friday Music',
  hostUserId: 'user-1',
  status: 'active',
  isPrivate: true,
  maxUsers: 10,
  createdAt: '2026-08-13T00:00:00.000Z',
  updatedAt: '2026-08-13T00:00:00.000Z',
};

const roomState: RoomState = {
  room,
  members: [member({ userId: 'user-1', role: 'host' }), member({ userId: 'user-2', name: 'Rahul' })],
  playback: null,
  serverTime: Date.now(),
};

beforeEach(() => {
  useRoomStore.getState().reset();
});

describe('room store', () => {
  it('does not duplicate a member who rejoins', () => {
    const store = useRoomStore.getState();
    store.applyRoomState(roomState);

    store.memberJoined(member({ userId: 'user-2', name: 'Rahul (new device)' }));

    const members = useRoomStore.getState().members;
    expect(members).toHaveLength(2);
    expect(members.find(m => m.userId === 'user-2')?.name).toBe('Rahul (new device)');
  });

  it('moves the host badge to exactly one member', () => {
    const store = useRoomStore.getState();
    store.applyRoomState(roomState);

    store.setHost('user-2');

    const { members, room: current } = useRoomStore.getState();
    expect(current?.hostUserId).toBe('user-2');
    expect(members.filter(m => m.role === 'host').map(m => m.userId)).toEqual(['user-2']);
  });

  it('keeps an offline member in the list with their last seen time', () => {
    const store = useRoomStore.getState();
    store.applyRoomState(roomState);

    store.setMemberOnline('user-2', false, '2026-08-13T01:00:00.000Z');

    const target = useRoomStore.getState().members.find(m => m.userId === 'user-2');
    expect(target?.isOnline).toBe(false);
    expect(target?.lastSeenAt).toBe('2026-08-13T01:00:00.000Z');
  });

  it('removes a member who leaves for good', () => {
    const store = useRoomStore.getState();
    store.applyRoomState(roomState);

    store.memberLeft('user-2');

    expect(useRoomStore.getState().members.map(m => m.userId)).toEqual(['user-1']);
  });

  it('clears playback when the room ends', () => {
    const store = useRoomStore.getState();
    store.applyRoomState({
      ...roomState,
      playback: {
        trackId: 't1',
        source: 'youtube',
        externalId: 'x',
        position: 30,
        isPlaying: true,
        serverTimestamp: Date.now(),
      },
    });

    store.roomEnded('The host ended this room');

    const state = useRoomStore.getState();
    expect(state.playback).toBeNull();
    expect(state.endedReason).toBe('The host ended this room');
  });
});
