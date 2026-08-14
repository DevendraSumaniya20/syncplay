import { redis, redisKeys } from '../redis/client';
import { logger } from '../utils/logger';

/**
 * Per-socket fixed-window limiter for Socket.IO events (PRD §27). A client
 * spamming playback:seek must not be able to fan thousands of broadcasts out
 * to every other member of a room.
 *
 * Fails open — Redis being down should degrade rate limiting, not the product.
 */
export async function allowSocketEvent(
  socketId: string,
  event: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  const key = redisKeys.rateLimit(`socket:${event}`, socketId);
  try {
    const results = await redis.multi().incr(key).expire(key, windowSeconds, 'NX').exec();
    const count = Number(results?.[0]?.[1] ?? 0);
    return count <= limit;
  } catch (err) {
    logger.error({ err, event }, 'Socket rate limiter unavailable — allowing event');
    return true;
  }
}
