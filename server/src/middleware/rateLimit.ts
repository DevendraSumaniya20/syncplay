import type { NextFunction, Request, Response } from 'express';
import { redis, redisKeys } from '../redis/client';
import { tooManyRequests } from '../utils/errors';
import { logger } from '../utils/logger';

interface RateLimitOptions {
  /** Bucket name, e.g. 'login'. */
  scope: string;
  /** Max requests allowed per window. */
  limit: number;
  /** Window length in seconds. */
  windowSeconds: number;
  /** Defaults to authenticated user id, falling back to client IP. */
  keyFn?: (req: Request) => string;
}

/**
 * Fixed-window counter in Redis. Shared across server instances, unlike an
 * in-memory limiter. Fails open — a Redis outage should not lock everyone out.
 */
export function rateLimit(options: RateLimitOptions) {
  const { scope, limit, windowSeconds, keyFn } = options;

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const identifier = keyFn?.(req) ?? req.userId ?? req.ip ?? 'unknown';
    const key = redisKeys.rateLimit(scope, identifier);

    try {
      const results = await redis.multi().incr(key).expire(key, windowSeconds, 'NX').exec();
      const count = Number(results?.[0]?.[1] ?? 0);

      res.setHeader('X-RateLimit-Limit', limit);
      res.setHeader('X-RateLimit-Remaining', Math.max(0, limit - count));

      if (count > limit) {
        next(tooManyRequests(`Rate limit exceeded for ${scope}. Try again shortly.`));
        return;
      }
      next();
    } catch (err) {
      logger.error({ err, scope }, 'Rate limiter unavailable — allowing request');
      next();
    }
  };
}
