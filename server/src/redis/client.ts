import Redis from 'ioredis';
import { env } from '../config/env';
import { logger } from '../utils/logger';

function createClient(label: string): Redis {
  const client = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null, lazyConnect: false });
  client.on('error', err => logger.error({ err, label }, 'Redis error'));
  client.on('connect', () => logger.debug({ label }, 'Redis connected'));
  return client;
}

/** Commands + key/value state. */
export const redis = createClient('main');

/**
 * Separate connections for pub/sub — a subscriber connection cannot issue
 * normal commands, so playback fan-out across server instances needs its own pair.
 */
export const redisPub = createClient('pub');
export const redisSub = createClient('sub');

export async function disconnectRedis(): Promise<void> {
  await Promise.allSettled([redis.quit(), redisPub.quit(), redisSub.quit()]);
}

export const redisKeys = {
  refreshToken: (jti: string) => `auth:refresh:${jti}`,
  userRefreshTokens: (userId: string) => `auth:user:${userId}:refresh`,
  roomState: (roomId: string) => `room:${roomId}:state`,
  roomUsers: (roomId: string) => `room:${roomId}:users`,
  rateLimit: (scope: string, id: string) => `rl:${scope}:${id}`,
};
