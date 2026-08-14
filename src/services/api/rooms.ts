import { api } from './client';
import type { Member, PlaybackState, Room, Track } from '../../types/api';

export async function createRoom(
  name: string,
  isPrivate: boolean,
  maxUsers: number,
): Promise<Room> {
  const { data } = await api.post<{ room: Room }>('/api/v1/rooms', { name, isPrivate, maxUsers });
  return data.room;
}

export async function getRoom(roomId: string): Promise<{ room: Room; members: Member[] }> {
  const { data } = await api.get<{ room: Room; members: Member[] }>(`/api/v1/rooms/${roomId}`);
  return data;
}

export async function endRoom(roomId: string): Promise<void> {
  await api.delete(`/api/v1/rooms/${roomId}`);
}

export async function transferHost(roomId: string, userId: string): Promise<Room> {
  const { data } = await api.post<{ room: Room }>(`/api/v1/rooms/${roomId}/transfer-host`, {
    userId,
  });
  return data.room;
}

export async function removeMember(roomId: string, userId: string): Promise<void> {
  await api.delete(`/api/v1/rooms/${roomId}/members/${userId}`);
}

export async function getCurrentTrack(
  roomId: string,
): Promise<{ track: Track | null; playback: PlaybackState | null }> {
  const { data } = await api.get<{ track: Track | null; playback: PlaybackState | null }>(
    `/api/v1/rooms/${roomId}/track`,
  );
  return data;
}
