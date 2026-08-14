import type { RequestStatus } from '@prisma/client';
import { prisma } from '../../database/prisma';
import { badRequest, notFound } from '../../utils/errors';
import type { TrackDTO } from '../../sockets/socket.events';
import * as playbackService from '../playback/playback.service';
import * as roomService from '../rooms/room.service';
import type { CreateRequestInput } from './request.schema';

export interface TrackRequestDTO {
  id: string;
  roomId: string;
  userId: string;
  userName: string;
  status: RequestStatus;
  track: TrackDTO;
  createdAt: Date;
  resolvedAt: Date | null;
}

/** How many pending requests one room will hold before it stops accepting more. */
const PENDING_CEILING = 25;

function toDTO(row: {
  id: string;
  roomId: string;
  userId: string;
  status: RequestStatus;
  createdAt: Date;
  resolvedAt: Date | null;
  user: { name: string };
  track: {
    id: string;
    source: 'youtube' | 'spotify' | 'other';
    externalId: string;
    title: string;
    artist: string | null;
    artworkUrl: string | null;
    duration: number | null;
  };
}): TrackRequestDTO {
  return {
    id: row.id,
    roomId: row.roomId,
    userId: row.userId,
    userName: row.user.name,
    status: row.status,
    track: row.track,
    createdAt: row.createdAt,
    resolvedAt: row.resolvedAt,
  };
}

const INCLUDE = { user: { select: { name: true } }, track: true } as const;

/**
 * A member proposing a track.
 *
 * The track row is created the same way a host's change-track creates it, so
 * accepting later is a lookup rather than a second round trip to the client for
 * metadata that may have scrolled off their screen by then.
 */
export async function createRequest(
  userId: string,
  input: CreateRequestInput,
): Promise<TrackRequestDTO> {
  await roomService.assertMembership(input.roomId, userId);

  const room = await roomService.getRoomById(input.roomId);
  if (room.status === 'ended') throw badRequest('This room has ended');
  if (room.hostUserId === userId) {
    // The host does not ask permission from themselves.
    throw badRequest('You are the host — play it directly');
  }

  const pending = await prisma.trackRequest.count({
    where: { roomId: input.roomId, status: 'pending' },
  });
  if (pending >= PENDING_CEILING) {
    throw badRequest('The host has too many requests waiting — try again shortly');
  }

  const track = await playbackService.upsertTrack(input.track);

  const existing = await prisma.trackRequest.findFirst({
    where: { roomId: input.roomId, trackId: track.id, status: 'pending' },
    include: INCLUDE,
  });
  // Someone already asked for this. Returning theirs keeps one track from
  // filling the host's queue with identical rows.
  if (existing) return toDTO(existing);

  const created = await prisma.trackRequest.create({
    data: { roomId: input.roomId, userId, trackId: track.id },
    include: INCLUDE,
  });

  return toDTO(created);
}

export interface ResolvedRequest {
  request: TrackRequestDTO;
  /** Present when the host accepted — the room has switched track. */
  playback: Awaited<ReturnType<typeof playbackService.changeTrack>> | null;
}

/**
 * The host's decision. Accepting runs the change-track the host already had the
 * authority to run — the request is a proposal, never a second way to control
 * playback.
 */
export async function resolveRequest(
  hostUserId: string,
  roomId: string,
  requestId: string,
  accept: boolean,
): Promise<ResolvedRequest> {
  await roomService.assertHost(roomId, hostUserId);

  const request = await prisma.trackRequest.findUnique({
    where: { id: requestId },
    include: INCLUDE,
  });
  if (!request || request.roomId !== roomId) throw notFound('No such request in this room');
  if (request.status !== 'pending') throw badRequest('That request has already been answered');

  const updated = await prisma.trackRequest.update({
    where: { id: requestId },
    data: { status: accept ? 'accepted' : 'declined', resolvedAt: new Date() },
    include: INCLUDE,
  });

  if (!accept) return { request: toDTO(updated), playback: null };

  const playback = await playbackService.changeTrack(
    roomId,
    {
      source: request.track.source,
      externalId: request.track.externalId,
      title: request.track.title,
      artist: request.track.artist ?? undefined,
      artworkUrl: request.track.artworkUrl ?? undefined,
      duration: request.track.duration ?? undefined,
    },
    true,
  );

  return { request: toDTO(updated), playback };
}

export async function listRequests(
  roomId: string,
  userId: string,
  status: RequestStatus = 'pending',
): Promise<TrackRequestDTO[]> {
  await roomService.assertMembership(roomId, userId);

  const rows = await prisma.trackRequest.findMany({
    where: { roomId, status },
    include: INCLUDE,
    orderBy: { createdAt: 'asc' },
    take: 50,
  });

  return rows.map(toDTO);
}
