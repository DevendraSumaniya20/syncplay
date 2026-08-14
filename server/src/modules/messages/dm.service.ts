import { prisma } from '../../database/prisma';
import { badRequest, forbidden, notFound } from '../../utils/errors';
import * as friendService from '../friends/friend.service';

export interface DirectMessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatarUrl: string | null;
  body: string;
  readAt: Date | null;
  createdAt: Date;
}

export interface ConversationDTO {
  id: string;
  /** The person on the other end — the viewer knows who they are. */
  user: { id: string; name: string; avatarUrl: string | null };
  lastMessage: { body: string; senderId: string; createdAt: Date } | null;
  unread: number;
  lastMessageAt: Date;
}

const USER_FIELDS = { id: true, name: true, avatarUrl: true } as const;

/** Conversations store the pair sorted, so both sides look one up the same way. */
function pair(a: string, b: string): { userAId: string; userBId: string } {
  return a < b ? { userAId: a, userBId: b } : { userAId: b, userBId: a };
}

function toMessageDTO(message: {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  readAt: Date | null;
  createdAt: Date;
  sender: { name: string; avatarUrl: string | null };
}): DirectMessageDTO {
  return {
    id: message.id,
    conversationId: message.conversationId,
    senderId: message.senderId,
    senderName: message.sender.name,
    senderAvatarUrl: message.sender.avatarUrl,
    body: message.body,
    readAt: message.readAt,
    createdAt: message.createdAt,
  };
}

/**
 * Direct messages are for friends only.
 *
 * Without this, a name in a member list is a way to message a stranger, and an
 * app where anyone can reach anyone needs blocking, reporting and moderation
 * before it ships. Requiring an accepted friend request means both people
 * agreed once, and unfriending closes the channel.
 */
async function assertFriends(userId: string, otherId: string): Promise<void> {
  if (userId === otherId) throw badRequest('You cannot message yourself');
  if (!(await friendService.areFriends(userId, otherId))) {
    throw forbidden('You can only message people you are friends with');
  }
}

/** Finds the thread, or opens it. The first message is what creates one. */
async function getOrCreateConversation(userId: string, otherId: string): Promise<{ id: string }> {
  const key = pair(userId, otherId);

  const existing = await prisma.conversation.findUnique({
    where: { userAId_userBId: key },
    select: { id: true },
  });
  if (existing) return existing;

  return prisma.conversation.create({ data: key, select: { id: true } });
}

export async function sendMessage(
  senderId: string,
  toUserId: string,
  body: string,
): Promise<DirectMessageDTO> {
  await assertFriends(senderId, toUserId);

  const conversation = await getOrCreateConversation(senderId, toUserId);

  // The message and the thread's sort key move together, so a list ordered by
  // lastMessageAt can never disagree with the messages inside it.
  const [message] = await prisma.$transaction([
    prisma.directMessage.create({
      data: { conversationId: conversation.id, senderId, body },
      include: { sender: { select: { name: true, avatarUrl: true } } },
    }),
    prisma.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: new Date() },
    }),
  ]);

  return toMessageDTO(message);
}

export async function listConversations(userId: string): Promise<ConversationDTO[]> {
  const rows = await prisma.conversation.findMany({
    where: { OR: [{ userAId: userId }, { userBId: userId }] },
    include: {
      userA: { select: USER_FIELDS },
      userB: { select: USER_FIELDS },
      messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      _count: {
        select: {
          // Unread means sent by the other person and never read by this one.
          messages: { where: { readAt: null, senderId: { not: userId } } },
        },
      },
    },
    orderBy: { lastMessageAt: 'desc' },
    take: 100,
  });

  return rows.map(row => {
    const other = row.userAId === userId ? row.userB : row.userA;
    const last = row.messages[0];

    return {
      id: row.id,
      user: other,
      lastMessage: last
        ? { body: last.body, senderId: last.senderId, createdAt: last.createdAt }
        : null,
      unread: row._count.messages,
      lastMessageAt: row.lastMessageAt,
    };
  });
}

async function assertParticipant(conversationId: string, userId: string): Promise<void> {
  const conversation = await prisma.conversation.findUnique({ where: { id: conversationId } });
  if (!conversation) throw notFound('No such conversation');
  if (conversation.userAId !== userId && conversation.userBId !== userId) {
    throw forbidden('That conversation is not yours');
  }
}

export interface DirectMessagePage {
  messages: DirectMessageDTO[];
  nextCursor: string | null;
}

/**
 * Newest first, walking backwards — a thread is read from the bottom, so the
 * first page anyone wants is the most recent one.
 */
export async function listMessages(
  conversationId: string,
  userId: string,
  options: { before?: string; limit: number },
): Promise<DirectMessagePage> {
  await assertParticipant(conversationId, userId);

  let cursorCreatedAt: Date | undefined;
  if (options.before) {
    const anchor = await prisma.directMessage.findUnique({ where: { id: options.before } });
    if (!anchor || anchor.conversationId !== conversationId) {
      throw notFound('That message is not in this conversation');
    }
    cursorCreatedAt = anchor.createdAt;
  }

  const rows = await prisma.directMessage.findMany({
    where: {
      conversationId,
      ...(cursorCreatedAt ? { createdAt: { lt: cursorCreatedAt } } : {}),
    },
    include: { sender: { select: { name: true, avatarUrl: true } } },
    orderBy: { createdAt: 'desc' },
    take: options.limit + 1,
  });

  const hasMore = rows.length > options.limit;
  const page = hasMore ? rows.slice(0, options.limit) : rows;

  return {
    messages: page.map(toMessageDTO),
    nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
  };
}

/** Marks the other person's messages read. Your own were never unread. */
export async function markRead(conversationId: string, userId: string): Promise<{ read: number }> {
  await assertParticipant(conversationId, userId);

  const result = await prisma.directMessage.updateMany({
    where: { conversationId, senderId: { not: userId }, readAt: null },
    data: { readAt: new Date() },
  });

  return { read: result.count };
}

/** Drives the badge on the Messages tab. */
export async function countUnread(userId: string): Promise<number> {
  return prisma.directMessage.count({
    where: {
      readAt: null,
      senderId: { not: userId },
      conversation: { OR: [{ userAId: userId }, { userBId: userId }] },
    },
  });
}

/** The thread with one person, opened if it does not exist yet. */
export async function openConversation(
  userId: string,
  otherId: string,
): Promise<{ id: string; user: { id: string; name: string; avatarUrl: string | null } }> {
  await assertFriends(userId, otherId);

  const conversation = await getOrCreateConversation(userId, otherId);
  const other = await prisma.user.findUnique({ where: { id: otherId }, select: USER_FIELDS });
  if (!other) throw notFound('No such person');

  return { id: conversation.id, user: other };
}
