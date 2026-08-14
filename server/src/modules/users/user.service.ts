import { prisma } from '../../database/prisma';
import { notFound } from '../../utils/errors';
import * as friendService from '../friends/friend.service';
import { AVATAR_URL_PREFIX, deleteAvatarFile } from './avatar.upload';

export interface ProfileDTO {
  id: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  followers: number;
  following: number;
  friends: number;
  isFollowing: boolean;
  isSelf: boolean;
  friendState: friendService.FriendState;
  createdAt: Date;
}

export interface SelfDTO extends ProfileDTO {
  email: string;
  pendingFriendRequests: number;
}

const PUBLIC_FIELDS = {
  id: true,
  name: true,
  avatarUrl: true,
  bio: true,
  createdAt: true,
} as const;

/**
 * Everything one screen needs about a person, in one call.
 *
 * The counts, the follow relationship and the friend state all come back
 * together because a profile screen that has to make four requests renders in
 * four stages, and every one of them is a chance to show the wrong button.
 */
export async function getProfile(viewerId: string, userId: string): Promise<ProfileDTO> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      ...PUBLIC_FIELDS,
      _count: { select: { followers: true, following: true } },
    },
  });
  if (!user) throw notFound('No such person');

  const [relation, friendState, friendCount] = await Promise.all([
    viewerId === userId
      ? Promise.resolve(null)
      : prisma.follow.findUnique({
          where: { followerId_followingId: { followerId: viewerId, followingId: userId } },
        }),
    friendService.getFriendState(viewerId, userId),
    prisma.friendship.count({ where: { OR: [{ userAId: userId }, { userBId: userId }] } }),
  ]);

  return {
    id: user.id,
    name: user.name,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    followers: user._count.followers,
    following: user._count.following,
    friends: friendCount,
    isFollowing: Boolean(relation),
    isSelf: viewerId === userId,
    friendState,
    createdAt: user.createdAt,
  };
}

export async function getSelf(userId: string): Promise<SelfDTO> {
  const [profile, user, pending] = await Promise.all([
    getProfile(userId, userId),
    prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
    friendService.countPendingIncoming(userId),
  ]);
  if (!user) throw notFound('No such person');

  return { ...profile, email: user.email, pendingFriendRequests: pending };
}

export async function updateProfile(
  userId: string,
  input: { name?: string; bio?: string | null },
): Promise<SelfDTO> {
  await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.bio !== undefined ? { bio: input.bio } : {}),
    },
  });

  return getSelf(userId);
}

/**
 * The old file is deleted after the new URL is saved, not before. If the write
 * fails, the user still has the avatar they had a second ago rather than none.
 */
export async function setAvatar(userId: string, filename: string): Promise<SelfDTO> {
  const current = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarUrl: true },
  });

  await prisma.user.update({
    where: { id: userId },
    data: { avatarUrl: `${AVATAR_URL_PREFIX}/${filename}` },
  });

  deleteAvatarFile(current?.avatarUrl ?? null);
  return getSelf(userId);
}

export async function removeAvatar(userId: string): Promise<SelfDTO> {
  const current = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarUrl: true },
  });

  await prisma.user.update({ where: { id: userId }, data: { avatarUrl: null } });
  deleteAvatarFile(current?.avatarUrl ?? null);

  return getSelf(userId);
}

export interface UserSearchResultDTO {
  id: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  friendState: friendService.FriendState;
}

/**
 * Finding someone to add. Name only — searching by email would turn the user
 * table into a way to confirm whether an address has an account here.
 */
export async function searchUsers(
  viewerId: string,
  query: string,
  limit: number,
): Promise<UserSearchResultDTO[]> {
  const users = await prisma.user.findMany({
    where: { name: { contains: query, mode: 'insensitive' }, id: { not: viewerId } },
    select: PUBLIC_FIELDS,
    orderBy: { name: 'asc' },
    take: limit,
  });

  const states = await Promise.all(
    users.map(user => friendService.getFriendState(viewerId, user.id)),
  );

  return users.map((user, index) => ({
    id: user.id,
    name: user.name,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    friendState: states[index] ?? 'none',
  }));
}
