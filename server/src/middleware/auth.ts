import type { NextFunction, Request, Response } from 'express';
import { unauthorized } from '../utils/errors';
import { verifyAccessToken } from '../modules/auth/token.service';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    next(unauthorized('Missing Bearer token'));
    return;
  }

  try {
    const payload = verifyAccessToken(header.slice(7).trim());
    req.userId = payload.sub;
    next();
  } catch (err) {
    next(err);
  }
}

/** Narrowing helper — routes behind requireAuth always have a userId. */
export function getUserId(req: Request): string {
  if (!req.userId) throw unauthorized();
  return req.userId;
}
