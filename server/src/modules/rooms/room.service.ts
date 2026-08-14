import { Prisma, type Room } from '@prisma/client';
import { prisma } from '../../database/prisma';
import { badRequest, conflict, forbidden, notFound } from '../../utils/errors';
import { generateRoomCode, normalizeRoomCode } from '../../utils/roomCode';
import { getOnlineUserIds, isUserOnline } from './room.presence';
import type { CreateRoomInput } from './room.schema';

export interface RoomDTO {
  id: string;
  code: string;
  name: string;
  hostUserId: string;
  status: 'active' | 'ended';
  isPrivate: boolean;
  maxUsers: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface MemberDTO {
  userId: string;
  name: string;
  avatarUrl: string | null;
  role: 'host' | 'member';
  isOnline: boolean;
  joinedAt: Date;
  lastSeenAt: Date;
}

const CODE_ATTEMPTS = 5;

export function toRoomDTO(room: Room): RoomDTO {
  return {
    id: room.id,
    code: room.code,
    name: room.name,
    hostUserId: room.hostUserId,
    status: room.status,
    isPrivate: room.isPrivate,
    maxUsers: room.maxUsers,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
  };
}

export async function createRoom(userId: string, input: CreateRoomInput): Promise<RoomDTO> {
  // Codes are short and human-typed, so collisions are possible — retry rather
  // than widening the code space.
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt += 1) {
    try {
      const room = await prisma.room.create({
        data: {
          code: generateRoomCode(),
          name: input.name,
          hostUserId: userId,
          isPrivate: input.isPrivate,
          maxUsers: input.maxUsers,
          members: { create: { userId, role: 'host' } },
        },
      });
      return toRoomDTO(room);
    } catch (err) {
      const isCodeCollision =
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002' &&
        (err.meta?.target as string[] | undefined)?.includes('code');
      if (!isCodeCollision) throw err;
    }
  }
  throw conflict('Could not allocate a unique room code, please retry');
}

export async function getRoomById(roomId: string): Promise<Room> {
  const room = await prisma.room.findUnique({ where: { id: roomId } });
  if (!room) throw notFound('Room not found');
  return room;
}

export async function getActiveRoomByCode(code: string): Promise<Room> {
  const room = await prisma.room.findUnique({ where: { code: normalizeRoomCode(code) } });
  if (!room) throw notFound('No room exists with that code');
  if (room.status === 'ended') throw badRequest('This room has ended');
  return room;
}

export async function assertMembership(roomId: string, userId: string): Promise<'host' | 'member'> {
  const member = await prisma.roomMember.findUnique({
    where: { roomId_userId: { roomId, userId } },
  });
  if (!member) throw forbidden('You are not a member of this room');
  return member.role;
}

export async function assertHost(roomId: string, userId: string): Promise<Room> {
  const room = await getRoomById(roomId);
  if (room.hostUserId !== userId) throw forbidden('Only the host can do that');
  return room;
}

export async function listMembers(roomId: string): Promise<MemberDTO[]> {
  const [members, onlineIds] = await Promise.all([
    prisma.roomMember.findMany({
      where: { roomId },
      include: { user: { select: { id: true, name: true, avatarUrl: true } } },
      orderBy: { joinedAt: 'asc' },
    }),
    getOnlineUserIds(roomId),
  ]);

  const online = new Set(onlineIds);
  return members.map(member => ({
    userId: member.userId,
    name: member.user.name,
    avatarUrl: member.user.avatarUrl,
    role: member.role,
    isOnline: online.has(member.userId),
    joinedAt: member.joinedAt,
    lastSeenAt: member.lastSeenAt,
  }));
}

/**
 * Idempotent: rejoining a room the user already belongs to is a no-op, not an
 * error — reconnects and second devices both land here.
 */
export async function joinRoomByCode(
  userId: string,
  code: string,
): Promise<{ room: Room; isNewMember: boolean }> {
  const room = await getActiveRoomByCode(code);

  const existing = await prisma.roomMember.findUnique({
    where: { roomId_userId: { roomId: room.id, userId } },
  });
  if (existing) {
    await prisma.roomMember.update({
      where: { id: existing.id },
      data: { lastSeenAt: new Date() },
    });
    return { room, isNewMember: false };
  }

  // Count and insert in one transaction. Checking the count outside a
  // transaction lets two simultaneous joins both see room for one more.
  try {
    await prisma.$transaction(async tx => {
      const memberCount = await tx.roomMember.count({ where: { roomId: room.id } });
      if (memberCount >= room.maxUsers) throw conflict('This room is full');
      await tx.roomMember.create({ data: { roomId: room.id, userId, role: 'member' } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (err) {
    // Serializable conflicts surface as P2034 — the loser of the race retries
    // into a room that is genuinely full by then.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2034') {
      throw conflict('This room is full');
    }
    throw err;
  }

  return { room, isNewMember: true };
}

export async function getMember(roomId: string, userId: string): Promise<MemberDTO | null> {
  const member = await prisma.roomMember.findUnique({
    where: { roomId_userId: { roomId, userId } },
    include: { user: { select: { name: true, avatarUrl: true } } },
  });
  if (!member) return null;

  return {
    userId: member.userId,
    name: member.user.name,
    avatarUrl: member.user.avatarUrl,
    role: member.role,
    isOnline: await isUserOnline(roomId, userId),
    joinedAt: member.joinedAt,
    lastSeenAt: member.lastSeenAt,
  };
}

export async function touchMember(roomId: string, userId: string): Promise<void> {
  await prisma.roomMember.updateMany({
    where: { roomId, userId },
    data: { lastSeenAt: new Date() },
  });
}

/** Removes membership. The host cannot leave without ending or transferring first. */
export async function leaveRoom(roomId: string, userId: string): Promise<void> {
  const room = await getRoomById(roomId);
  if (room.hostUserId === userId) {
    throw badRequest('Transfer host or end the room before leaving');
  }
  await prisma.roomMember.deleteMany({ where: { roomId, userId } });
}

export async function removeMember(
  roomId: string,
  actorId: string,
  targetUserId: string,
): Promise<void> {
  const room = await assertHost(roomId, actorId);
  if (targetUserId === room.hostUserId) throw badRequest('The host cannot be removed');
  const deleted = await prisma.roomMember.deleteMany({ where: { roomId, userId: targetUserId } });
  if (deleted.count === 0) throw notFound('That user is not a member of this room');
}

export async function transferHost(
  roomId: string,
  actorId: string,
  targetUserId: string,
): Promise<RoomDTO> {
  const room = await assertHost(roomId, actorId);
  if (targetUserId === actorId) throw badRequest('You are already the host');

  const target = await prisma.roomMember.findUnique({
    where: { roomId_userId: { roomId, userId: targetUserId } },
  });
  if (!target) throw notFound('That user is not a member of this room');

  const [updatedRoom] = await prisma.$transaction([
    prisma.room.update({ where: { id: roomId }, data: { hostUserId: targetUserId } }),
    prisma.roomMember.update({ where: { id: target.id }, data: { role: 'host' } }),
    prisma.roomMember.updateMany({
      where: { roomId, userId: room.hostUserId },
      data: { role: 'member' },
    }),
  ]);

  return toRoomDTO(updatedRoom);
}

/**
 * Picks the longest-standing remaining member. Used when the host disconnects
 * for good (PRD §29); returns null when nobody is left to promote.
 */
export async function pickSuccessorHost(
  roomId: string,
  excludeUserId: string,
): Promise<string | null> {
  const candidate = await prisma.roomMember.findFirst({
    where: { roomId, userId: { not: excludeUserId } },
    orderBy: { joinedAt: 'asc' },
  });
  return candidate?.userId ?? null;
}

/** Promotes a member without host-permission checks — server-initiated only. */
export async function forceTransferHost(roomId: string, targetUserId: string): Promise<RoomDTO> {
  const room = await getRoomById(roomId);
  const [updatedRoom] = await prisma.$transaction([
    prisma.room.update({ where: { id: roomId }, data: { hostUserId: targetUserId } }),
    prisma.roomMember.updateMany({
      where: { roomId, userId: targetUserId },
      data: { role: 'host' },
    }),
    prisma.roomMember.updateMany({
      where: { roomId, userId: room.hostUserId },
      data: { role: 'member' },
    }),
  ]);
  return toRoomDTO(updatedRoom);
}

export async function endRoom(roomId: string, actorId: string): Promise<RoomDTO> {
  await assertHost(roomId, actorId);
  const room = await prisma.room.update({ where: { id: roomId }, data: { status: 'ended' } });
  return toRoomDTO(room);
}
