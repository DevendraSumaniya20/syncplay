import crypto from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../../config/env';
import { redis, redisKeys } from '../../redis/client';
import { unauthorized } from '../../utils/errors';
import { logger } from '../../utils/logger';

export interface AccessTokenPayload {
  sub: string;
  type: 'access';
  /** Standard JWT expiry, seconds since epoch. Set by jsonwebtoken on sign. */
  exp?: number;
}

interface RefreshTokenPayload {
  sub: string;
  jti: string;
  type: 'refresh';
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

const REFRESH_TTL_SECONDS = env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60;

function signAccessToken(userId: string): string {
  const payload: AccessTokenPayload = { sub: userId, type: 'access' };
  const options: SignOptions = { expiresIn: env.ACCESS_TOKEN_TTL as SignOptions['expiresIn'] };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, options);
}

async function signRefreshToken(userId: string): Promise<string> {
  const jti = crypto.randomUUID();
  const payload: RefreshTokenPayload = { sub: userId, jti, type: 'refresh' };
  const token = jwt.sign(payload, env.JWT_REFRESH_SECRET, { expiresIn: REFRESH_TTL_SECONDS });

  // Redis is the source of truth for which refresh tokens are still live —
  // a signed-but-revoked token must not be accepted.
  await redis
    .multi()
    .set(redisKeys.refreshToken(jti), userId, 'EX', REFRESH_TTL_SECONDS)
    .sadd(redisKeys.userRefreshTokens(userId), jti)
    .expire(redisKeys.userRefreshTokens(userId), REFRESH_TTL_SECONDS)
    .exec();

  return token;
}

export async function issueTokenPair(userId: string): Promise<TokenPair> {
  const [accessToken, refreshToken] = await Promise.all([
    Promise.resolve(signAccessToken(userId)),
    signRefreshToken(userId),
  ]);
  return { accessToken, refreshToken, expiresIn: env.ACCESS_TOKEN_TTL };
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    if (decoded.type !== 'access') throw unauthorized('Invalid token type');
    return decoded;
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) throw unauthorized('Access token expired');
    throw unauthorized('Invalid access token');
  }
}

function verifyRefreshSignature(token: string): RefreshTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
    if (decoded.type !== 'refresh') throw unauthorized('Invalid token type');
    return decoded;
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) throw unauthorized('Refresh token expired');
    throw unauthorized('Invalid refresh token');
  }
}

async function revokeAllForUser(userId: string): Promise<void> {
  const setKey = redisKeys.userRefreshTokens(userId);
  const jtis = await redis.smembers(setKey);
  const pipeline = redis.multi();
  for (const jti of jtis) pipeline.del(redisKeys.refreshToken(jti));
  pipeline.del(setKey);
  await pipeline.exec();
}

/**
 * Rotate a refresh token. The presented token is consumed; a fresh pair is returned.
 * A valid signature whose jti is absent from Redis means the token was already used
 * (or revoked) — treat it as theft and drop every session for that user.
 */
export async function rotateRefreshToken(token: string): Promise<TokenPair> {
  const { sub: userId, jti } = verifyRefreshSignature(token);

  const deleted = await redis.del(redisKeys.refreshToken(jti));
  if (deleted === 0) {
    logger.warn({ userId, jti }, 'Refresh token reuse detected — revoking all sessions');
    await revokeAllForUser(userId);
    throw unauthorized('Refresh token is no longer valid');
  }
  await redis.srem(redisKeys.userRefreshTokens(userId), jti);

  return issueTokenPair(userId);
}

/** Invalidate a single refresh token (logout). Silent on already-invalid tokens. */
export async function revokeRefreshToken(token: string): Promise<void> {
  let payload: RefreshTokenPayload;
  try {
    payload = verifyRefreshSignature(token);
  } catch {
    return;
  }
  await redis
    .multi()
    .del(redisKeys.refreshToken(payload.jti))
    .srem(redisKeys.userRefreshTokens(payload.sub), payload.jti)
    .exec();
}

export { revokeAllForUser };
