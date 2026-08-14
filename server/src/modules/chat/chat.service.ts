import type { Message, MessageKind } from '@prisma/client';
import { prisma } from '../../database/prisma';
import { badRequest, notFound } from '../../utils/errors';
import * as roomService from '../rooms/room.service';
import type { SendMessageInput } from './chat.schema';

export interface MessageDTO {
  id: string;
  roomId: string;
  userId: string;
  userName: string;
  avatarUrl: string | null;
  body: string;
  kind: MessageKind;
  /** Track position when sent, in seconds. Null if nothing was playing. */
  atPosition: number | null;
  createdAt: Date;
}

type MessageWithUser = Message & { user: { name: string; avatarUrl: string | null } };

export function toMessageDTO(message: MessageWithUser): MessageDTO {
  return {
    id: message.id,
    roomId: message.roomId,
    userId: message.userId,
    userName: message.user.name,
    avatarUrl: message.user.avatarUrl,
    body: message.body,
    kind: message.kind,
    atPosition: message.atPosition,
    createdAt: message.createdAt,
  };
}

/**
 * Membership is re-checked here rather than trusted from the socket, for the
 * same reason playback re-checks host ownership: the room id arrives from the
 * client, and a client can say anything.
 */
export async function sendMessage(userId: string, input: SendMessageInput): Promise<MessageDTO> {
  await roomService.assertMembership(input.roomId, userId);

  const room = await roomService.getRoomById(input.roomId);
  if (room.status === 'ended') throw badRequest('This room has ended');

  const message = await prisma.message.create({
    data: {
      roomId: input.roomId,
      userId,
      body: input.body,
      kind: input.kind,
      atPosition: input.atPosition ?? null,
    },
    include: { user: { select: { name: true, avatarUrl: true } } },
  });

  return toMessageDTO(message);
}

export interface MessagePage {
  messages: MessageDTO[];
  /** Pass back as `before` to fetch the page above this one. Null at the top. */
  nextCursor: string | null;
}

/**
 * Newest first, walking backwards. Chat is read from the bottom, so the first
 * page a client wants is the most recent one — an offset-paged list would have
 * to know the total before it could ask for it, and the total moves.
 */
export async function listMessages(
  roomId: string,
  userId: string,
  options: { before?: string; limit: number },
): Promise<MessagePage> {
  await roomService.assertMembership(roomId, userId);

  let cursorCreatedAt: Date | undefined;
  if (options.before) {
    const anchor = await prisma.message.findUnique({ where: { id: options.before } });
    if (!anchor || anchor.roomId !== roomId) throw notFound('That message is not in this room');
    cursorCreatedAt = anchor.createdAt;
  }

  // One extra row answers "is there another page?" without a second count query.
  const rows = await prisma.message.findMany({
    where: { roomId, ...(cursorCreatedAt ? { createdAt: { lt: cursorCreatedAt } } : {}) },
    include: { user: { select: { name: true, avatarUrl: true } } },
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
