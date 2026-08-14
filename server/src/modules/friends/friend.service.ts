import type { FriendRequestStatus } from '@prisma/client';
import { prisma } from '../../database/prisma';
import { badRequest, forbidden, notFound } from '../../utils/errors';

export interface FriendRequestDTO {
  id: string;
  fromUserId: string;
  toUserId: string;
  status: FriendRequestStatus;
  message: string | null;
  createdAt: Date;
  respondedAt: Date | null;
  /** The other person, whichever direction this request runs. */
  user: { id: string; name: string; avatarUrl: string | null; bio: string | null };
}

export interface FriendDTO {
  id: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  friendsSince: Date;
}

/**
 * Where two people stand with each other, from the viewer's side.
 *
 * `incoming` and `outgoing` are deliberately different values rather than one
 * "pending": the app has to draw an Accept button for one and a Cancel button
 * for the other, and a single state would make that a second query.
 */
export type FriendState = 'none' | 'friends' | 'incoming' | 'outgoing';

const USER_FIELDS = { id: true, name: true, avatarUrl: true, bio: true } as const;

/** Friendship rows store the pair sorted, so both sides look it up the same way. */
function pair(a: string, b: string): { userAId: string; userBId: string } {
  return a < b ? { userAId: a, userBId: b } : { userAId: b, userBId: a };
}

export async function areFriends(a: string, b: string): Promise<boolean> {
  if (a === b) return false;
  const row = await prisma.friendship.findUnique({ where: { userAId_userBId: pair(a, b) } });
  return Boolean(row);
}

export async function getFriendState(viewerId: string, otherId: string): Promise<FriendState> {
  if (viewerId === otherId) return 'none';

  if (await areFriends(viewerId, otherId)) return 'friends';

  const requests = await prisma.friendRequest.findMany({
    where: {
      status: 'pending',
      OR: [
        { fromUserId: viewerId, toUserId: otherId },
        { fromUserId: otherId, toUserId: viewerId },
      ],
    },
  });

  const outgoing = requests.find(r => r.fromUserId === viewerId);
  if (outgoing) return 'outgoing';
  if (requests.length > 0) return 'incoming';
  return 'none';
}

export interface SendResult {
  request: FriendRequestDTO | null;
  /** True when the other person had already asked, so this closed the loop. */
  autoAccepted: boolean;
}

/**
 * Sending a request.
 *
 * Two cases are not errors even though they look like them:
 *
 * - **They already asked you.** Two people who both pressed Add should end up
 *   friends, not holding two crossed requests neither of them can resolve.
 *   The pending inbound request is accepted instead.
 * - **You already asked.** The caller wants a state, so returning the existing
 *   pending request is the honest answer rather than a duplicate row.
 */
export async function sendRequest(
  fromUserId: string,
  toUserId: string,
  message?: string,
): Promise<SendResult> {
  if (fromUserId === toUserId) throw badRequest('You cannot add yourself');

  const target = await prisma.user.findUnique({ where: { id: toUserId }, select: USER_FIELDS });
  if (!target) throw notFound('No such person');

  if (await areFriends(fromUserId, toUserId)) throw badRequest('You are already friends');

  const inbound = await prisma.friendRequest.findUnique({
    where: { fromUserId_toUserId: { fromUserId: toUserId, toUserId: fromUserId } },
  });
  if (inbound?.status === 'pending') {
    const accepted = await acceptRequest(fromUserId, inbound.id);
    return { request: accepted, autoAccepted: true };
  }

  const existing = await prisma.friendRequest.findUnique({
    where: { fromUserId_toUserId: { fromUserId, toUserId } },
  });

  // A declined or cancelled request is reopened rather than replaced: asking
  // again is allowed, and the row is where "they said no once" is recorded.
  const row = existing
    ? await prisma.friendRequest.update({
        where: { id: existing.id },
        data: { status: 'pending', message: message ?? null, respondedAt: null },
        include: { to: { select: USER_FIELDS } },
      })
    : await prisma.friendRequest.create({
        data: { fromUserId, toUserId, message: message ?? null },
        include: { to: { select: USER_FIELDS } },
      });

  return {
    request: {
      id: row.id,
      fromUserId: row.fromUserId,
      toUserId: row.toUserId,
      status: row.status,
      message: row.message,
      createdAt: row.createdAt,
      respondedAt: row.respondedAt,
      user: row.to,
    },
    autoAccepted: false,
  };
}

export async function acceptRequest(userId: string, requestId: string): Promise<FriendRequestDTO> {
  const request = await prisma.friendRequest.findUnique({
    where: { id: requestId },
    include: { from: { select: USER_FIELDS } },
  });
  if (!request) throw notFound('No such request');
  if (request.toUserId !== userId) throw forbidden('That request was not sent to you');
  if (request.status !== 'pending') throw badRequest('That request has already been answered');

  // One transaction: a friendship that exists without its request being closed
  // would let the same request be accepted twice.
  const [updated] = await prisma.$transaction([
    prisma.friendRequest.update({
      where: { id: requestId },
      data: { status: 'accepted', respondedAt: new Date() },
      include: { from: { select: USER_FIELDS } },
    }),
    prisma.friendship.create({ data: pair(request.fromUserId, request.toUserId) }),
  ]);

  return {
    id: updated.id,
    fromUserId: updated.fromUserId,
    toUserId: updated.toUserId,
    status: updated.status,
    message: updated.message,
    createdAt: updated.createdAt,
    respondedAt: updated.respondedAt,
    user: updated.from,
  };
}

export async function declineRequest(userId: string, requestId: string): Promise<FriendRequestDTO> {
  const request = await prisma.friendRequest.findUnique({ where: { id: requestId } });
  if (!request) throw notFound('No such request');
  if (request.toUserId !== userId) throw forbidden('That request was not sent to you');
  if (request.status !== 'pending') throw badRequest('That request has already been answered');

  const updated = await prisma.friendRequest.update({
    where: { id: requestId },
    data: { status: 'declined', respondedAt: new Date() },
    include: { from: { select: USER_FIELDS } },
  });

  return {
    id: updated.id,
    fromUserId: updated.fromUserId,
    toUserId: updated.toUserId,
    status: updated.status,
    message: updated.message,
    createdAt: updated.createdAt,
    respondedAt: updated.respondedAt,
    user: updated.from,
  };
}

/** Withdrawing your own request. Silent — the other person is never told. */
export async function cancelRequest(userId: string, requestId: string): Promise<{ ok: true }> {
  const request = await prisma.friendRequest.findUnique({ where: { id: requestId } });
  if (!request) throw notFound('No such request');
  if (request.fromUserId !== userId) throw forbidden('That is not your request');
  if (request.status !== 'pending') throw badRequest('That request has already been answered');

  await prisma.friendRequest.update({
    where: { id: requestId },
    data: { status: 'cancelled', respondedAt: new Date() },
  });

  return { ok: true };
}

export async function listRequests(
  userId: string,
  direction: 'incoming' | 'outgoing',
  status: FriendRequestStatus,
): Promise<FriendRequestDTO[]> {
  const rows = await prisma.friendRequest.findMany({
    where: direction === 'incoming' ? { toUserId: userId, status } : { fromUserId: userId, status },
    include: { from: { select: USER_FIELDS }, to: { select: USER_FIELDS } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  return rows.map(row => ({
    id: row.id,
    fromUserId: row.fromUserId,
    toUserId: row.toUserId,
    status: row.status,
    message: row.message,
    createdAt: row.createdAt,
    respondedAt: row.respondedAt,
    // Always the other person — the viewer knows who they are.
    user: direction === 'incoming' ? row.from : row.to,
  }));
}

export async function listFriends(userId: string): Promise<FriendDTO[]> {
  const rows = await prisma.friendship.findMany({
    where: { OR: [{ userAId: userId }, { userBId: userId }] },
    include: { userA: { select: USER_FIELDS }, userB: { select: USER_FIELDS } },
    orderBy: { createdAt: 'desc' },
  });

  return rows.map(row => {
    const other = row.userAId === userId ? row.userB : row.userA;
    return {
      id: other.id,
      name: other.name,
      avatarUrl: other.avatarUrl,
      bio: other.bio,
      friendsSince: row.createdAt,
    };
  });
}

/**
 * Unfriending also clears the requests between the two, so the pair goes back
 * to a clean slate. Leaving an accepted request behind would make a later
 * re-add look like it had already been answered.
 */
export async function unfriend(userId: string, otherId: string): Promise<{ ok: true }> {
  await prisma.$transaction([
    prisma.friendship.deleteMany({ where: pair(userId, otherId) }),
    prisma.friendRequest.deleteMany({
      where: {
        OR: [
          { fromUserId: userId, toUserId: otherId },
          { fromUserId: otherId, toUserId: userId },
        ],
      },
    }),
  ]);

  return { ok: true };
}

export async function countPendingIncoming(userId: string): Promise<number> {
  return prisma.friendRequest.count({ where: { toUserId: userId, status: 'pending' } });
}
