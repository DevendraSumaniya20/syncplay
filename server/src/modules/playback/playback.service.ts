import type { Track } from '@prisma/client';
import { prisma } from '../../database/prisma';
import { redis, redisKeys } from '../../redis/client';
import type { PlaybackStateDTO } from '../../sockets/socket.events';
import { badRequest } from '../../utils/errors';
import type { TrackInput } from './playback.schema';
import {
  clampPosition,
  emptyState,
  projectState,
  toPlaybackDTO,
  type StoredPlaybackState,
} from './playback.projection';

export { projectState, toPlaybackDTO, type StoredPlaybackState };

/**
 * Playback persistence and orchestration. The clock arithmetic itself lives in
 * playback.projection — Redis holds the state because playback events are hot
 * and per-room; PostgreSQL only ever sees track metadata, never audio.
 */

const STATE_TTL_SECONDS = 24 * 60 * 60;

export async function getRawState(roomId: string): Promise<StoredPlaybackState | null> {
  const raw = await redis.get(redisKeys.roomState(roomId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredPlaybackState;
  } catch {
    return null;
  }
}

async function writeState(roomId: string, state: StoredPlaybackState): Promise<void> {
  await redis.set(redisKeys.roomState(roomId), JSON.stringify(state), 'EX', STATE_TTL_SECONDS);
}

export async function getProjectedState(roomId: string): Promise<PlaybackStateDTO | null> {
  const state = await getRawState(roomId);
  if (!state) return null;
  return toPlaybackDTO(projectState(state));
}

async function requireState(roomId: string): Promise<StoredPlaybackState> {
  const state = await getRawState(roomId);
  if (!state || !state.trackId) throw badRequest('No track is loaded in this room');
  return state;
}

export async function play(roomId: string, position?: number): Promise<PlaybackStateDTO> {
  const current = projectState(await requireState(roomId));
  const next: StoredPlaybackState = {
    ...current,
    position: clampPosition(current, position ?? current.position),
    isPlaying: true,
    serverTimestamp: Date.now(),
  };
  await writeState(roomId, next);
  return toPlaybackDTO(next);
}

export async function pause(roomId: string, position?: number): Promise<PlaybackStateDTO> {
  const current = projectState(await requireState(roomId));
  const next: StoredPlaybackState = {
    ...current,
    position: clampPosition(current, position ?? current.position),
    isPlaying: false,
    serverTimestamp: Date.now(),
  };
  await writeState(roomId, next);
  return toPlaybackDTO(next);
}

export async function seek(roomId: string, position: number): Promise<PlaybackStateDTO> {
  const current = projectState(await requireState(roomId));
  const next: StoredPlaybackState = {
    ...current,
    position: clampPosition(current, position),
    serverTimestamp: Date.now(),
  };
  await writeState(roomId, next);
  return toPlaybackDTO(next);
}

/** Stores identifier + metadata only. The audio itself never touches our servers. */
export async function upsertTrack(input: TrackInput): Promise<Track> {
  return prisma.track.upsert({
    where: { source_externalId: { source: input.source, externalId: input.externalId } },
    create: {
      source: input.source,
      externalId: input.externalId,
      title: input.title,
      artist: input.artist ?? null,
      artworkUrl: input.artworkUrl ?? null,
      duration: input.duration ?? null,
    },
    update: {
      title: input.title,
      ...(input.artist !== undefined ? { artist: input.artist } : {}),
      ...(input.artworkUrl !== undefined ? { artworkUrl: input.artworkUrl } : {}),
      ...(input.duration !== undefined ? { duration: input.duration } : {}),
    },
  });
}

export interface TrackChangeResult {
  playback: PlaybackStateDTO;
  track: Track;
}

export async function changeTrack(
  roomId: string,
  input: TrackInput,
  autoplay: boolean,
): Promise<TrackChangeResult> {
  const track = await upsertTrack(input);
  const previous = await getRawState(roomId);

  const next: StoredPlaybackState = {
    ...emptyState(),
    trackId: track.id,
    source: track.source,
    externalId: track.externalId,
    position: 0,
    isPlaying: autoplay,
    serverTimestamp: Date.now(),
    duration: track.duration ?? null,
  };
  await writeState(roomId, next);

  await closeHistoryEntry(roomId, previous?.trackId ?? null);
  await prisma.roomHistory.create({ data: { roomId, trackId: track.id } });

  return { playback: toPlaybackDTO(next), track };
}

async function closeHistoryEntry(roomId: string, trackId: string | null): Promise<void> {
  if (!trackId) return;
  const open = await prisma.roomHistory.findFirst({
    where: { roomId, trackId, endedAt: null },
    orderBy: { startedAt: 'desc' },
  });
  if (open) {
    await prisma.roomHistory.update({ where: { id: open.id }, data: { endedAt: new Date() } });
  }
}

/**
 * Records a track's real length, learned once the host's player has loaded it.
 * Only fills a gap or corrects a stale value for the track that is actually
 * playing — a late report about a previous track must not clobber the room.
 */
export async function reportDuration(
  roomId: string,
  trackId: string,
  duration: number,
): Promise<PlaybackStateDTO | null> {
  const state = await getRawState(roomId);
  if (!state || state.trackId !== trackId) return null;
  if (state.duration !== null && Math.abs(state.duration - duration) < 1) return null;

  await prisma.track.update({ where: { id: trackId }, data: { duration } });

  const next = { ...projectState(state), duration };
  await writeState(roomId, next);
  return toPlaybackDTO(next);
}

export async function getCurrentTrack(roomId: string): Promise<Track | null> {
  const state = await getRawState(roomId);
  if (!state?.trackId) return null;
  return prisma.track.findUnique({ where: { id: state.trackId } });
}

export async function clearState(roomId: string): Promise<void> {
  await redis.del(redisKeys.roomState(roomId));
}
