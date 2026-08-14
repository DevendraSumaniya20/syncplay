import { redis, redisKeys } from '../../redis/client';

/**
 * Live presence lives in Redis, not PostgreSQL — a socket connect/disconnect
 * must not cost a database write. PostgreSQL keeps durable membership
 * (room_members); Redis answers "who is online right now".
 *
 * A user may hold several sockets (two devices, or a reconnect that overlaps
 * the old connection), so presence is reference-counted per user.
 */

const PRESENCE_TTL_SECONDS = 24 * 60 * 60;

const userSocketsKey = (roomId: string, userId: string) => `room:${roomId}:user:${userId}:sockets`;

export interface PresenceChange {
  /** True when this was the user's first socket in the room. */
  becameOnline: boolean;
  /** True when this was the user's last socket in the room. */
  becameOffline: boolean;
}

export async function addPresence(
  roomId: string,
  userId: string,
  socketId: string,
): Promise<PresenceChange> {
  const socketsKey = userSocketsKey(roomId, userId);
  const results = await redis
    .multi()
    .sadd(socketsKey, socketId)
    .expire(socketsKey, PRESENCE_TTL_SECONDS)
    .sadd(redisKeys.roomUsers(roomId), userId)
    .expire(redisKeys.roomUsers(roomId), PRESENCE_TTL_SECONDS)
    .scard(socketsKey)
    .exec();

  const socketCount = Number(results?.[4]?.[1] ?? 0);
  return { becameOnline: socketCount === 1, becameOffline: false };
}

export async function removePresence(
  roomId: string,
  userId: string,
  socketId: string,
): Promise<PresenceChange> {
  const socketsKey = userSocketsKey(roomId, userId);
  const results = await redis.multi().srem(socketsKey, socketId).scard(socketsKey).exec();
  const remaining = Number(results?.[1]?.[1] ?? 0);

  if (remaining === 0) {
    await redis.multi().del(socketsKey).srem(redisKeys.roomUsers(roomId), userId).exec();
    return { becameOnline: false, becameOffline: true };
  }
  return { becameOnline: false, becameOffline: false };
}

export async function getOnlineUserIds(roomId: string): Promise<string[]> {
  return redis.smembers(redisKeys.roomUsers(roomId));
}

export async function isUserOnline(roomId: string, userId: string): Promise<boolean> {
  return (await redis.sismember(redisKeys.roomUsers(roomId), userId)) === 1;
}

export async function countOnline(roomId: string): Promise<number> {
  return redis.scard(redisKeys.roomUsers(roomId));
}

/** Drop one user's presence entirely — used when they are removed from a room. */
export async function clearUserPresence(roomId: string, userId: string): Promise<void> {
  await redis
    .multi()
    .del(userSocketsKey(roomId, userId))
    .srem(redisKeys.roomUsers(roomId), userId)
    .exec();
}

/** Drop every presence record for a room — used when a room ends. */
export async function clearRoomPresence(roomId: string): Promise<void> {
  const userIds = await getOnlineUserIds(roomId);
  const pipeline = redis.multi();
  for (const userId of userIds) pipeline.del(userSocketsKey(roomId, userId));
  pipeline.del(redisKeys.roomUsers(roomId));
  await pipeline.exec();
}
