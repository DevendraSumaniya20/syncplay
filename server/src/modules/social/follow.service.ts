import { Prisma } from '@prisma/client';
import { prisma } from '../../database/prisma';
import { badRequest, notFound } from '../../utils/errors';

export interface PublicUserDTO {
  id: string;
  name: string;
  avatarUrl: string | null;
  followers: number;
  following: number;
  /** Whether the person asking follows this user. */
  isFollowing: boolean;
  /** True when this is the person asking. */
  isSelf: boolean;
}

export interface FollowSummaryDTO {
  id: string;
  name: string;
  avatarUrl: string | null;
  followedAt: Date;
}

export interface LiveRoomDTO {
  roomId: string;
  code: string;
  name: string;
  hostUserId: string;
  hostName: string;
  hostAvatarUrl: string | null;
  startedAt: Date;
}

export async function follow(followerId: string, followingId: string): Promise<{ following: true }> {
  if (followerId === followingId) throw badRequest('You cannot follow yourself');

  const target = await prisma.user.findUnique({ where: { id: followingId } });
  if (!target) throw notFound('No such person');

  try {
    await prisma.follow.create({ data: { followerId, followingId } });
  } catch (err) {
    // Already following. The caller asked for a state, not an event, so
    // arriving at that state twice is a success rather than a conflict.
    const isDuplicate =
      err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
    if (!isDuplicate) throw err;
  }

  return { following: true };
}

export async function unfollow(
  followerId: string,
  followingId: string,
): Promise<{ following: false }> {
  await prisma.follow.deleteMany({ where: { followerId, followingId } });
  return { following: false };
}

export async function getProfile(viewerId: string, userId: string): Promise<PublicUserDTO> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      avatarUrl: true,
      _count: { select: { followers: true, following: true } },
    },
  });
  if (!user) throw notFound('No such person');

  const relation =
    viewerId === userId
      ? null
      : await prisma.follow.findUnique({
          where: { followerId_followingId: { followerId: viewerId, followingId: userId } },
        });

  return {
    id: user.id,
    name: user.name,
    avatarUrl: user.avatarUrl,
    followers: user._count.followers,
    following: user._count.following,
    isFollowing: Boolean(relation),
    isSelf: viewerId === userId,
  };
}

export async function listFollowing(userId: string): Promise<FollowSummaryDTO[]> {
  const rows = await prisma.follow.findMany({
    where: { followerId: userId },
    include: { following: { select: { id: true, name: true, avatarUrl: true } } },
    orderBy: { createdAt: 'desc' },
  });

  return rows.map(row => ({
    id: row.following.id,
    name: row.following.name,
    avatarUrl: row.following.avatarUrl,
    followedAt: row.createdAt,
  }));
}

export async function listFollowers(userId: string): Promise<FollowSummaryDTO[]> {
  const rows = await prisma.follow.findMany({
    where: { followingId: userId },
    include: { follower: { select: { id: true, name: true, avatarUrl: true } } },
    orderBy: { createdAt: 'desc' },
  });

  return rows.map(row => ({
    id: row.follower.id,
    name: row.follower.name,
    avatarUrl: row.follower.avatarUrl,
    followedAt: row.createdAt,
  }));
}

/**
 * Rooms worth walking into: hosted by someone you follow, active, and public.
 *
 * A private room never appears here. Its code is the only thing keeping it
 * private, so surfacing one in a feed would quietly undo the setting the host
 * chose. A public room's code is not a secret, so it ships with the row and the
 * app can offer a one-tap join.
 */
export async function listLiveFromFollowing(userId: string): Promise<LiveRoomDTO[]> {
  const following = await prisma.follow.findMany({
    where: { followerId: userId },
    select: { followingId: true },
  });
  if (following.length === 0) return [];

  const rooms = await prisma.room.findMany({
    where: {
      status: 'active',
      isPrivate: false,
      hostUserId: { in: following.map(f => f.followingId) },
    },
    include: { host: { select: { id: true, name: true, avatarUrl: true } } },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  return rooms.map(room => ({
    roomId: room.id,
    code: room.code,
    name: room.name,
    hostUserId: room.host.id,
    hostName: room.host.name,
    hostAvatarUrl: room.host.avatarUrl,
    startedAt: room.createdAt,
  }));
}

/** Ids only — used to fan a notification out to a host's followers. */
export async function getFollowerIds(userId: string): Promise<string[]> {
  const rows = await prisma.follow.findMany({
    where: { followingId: userId },
    select: { followerId: true },
  });
  return rows.map(row => row.followerId);
}
