import type { Socket } from 'socket.io';
import type { ExtendedError } from 'socket.io/dist/namespace';
import { prisma } from '../database/prisma';
import { verifyAccessToken } from '../modules/auth/token.service';
import { AppError } from '../utils/errors';
import { logger } from '../utils/logger';

export interface SocketUser {
  id: string;
  name: string;
  avatarUrl: string | null;
}

declare module 'socket.io' {
  interface Socket {
    user?: SocketUser;
    /** Room the socket is currently joined to, set by the room:join handler. */
    roomId?: string;
  }
}

/**
 * Every connection authenticates during the handshake. Nothing the client
 * claims later (userId, role, roomId) is trusted — identity comes from here.
 */
export async function socketAuthMiddleware(
  socket: Socket,
  next: (err?: ExtendedError) => void,
): Promise<void> {
  const raw =
    (socket.handshake.auth?.token as string | undefined) ??
    (socket.handshake.headers.authorization as string | undefined);

  if (!raw) {
    next(new Error('UNAUTHORIZED: missing token'));
    return;
  }

  const token = raw.startsWith('Bearer ') ? raw.slice(7).trim() : raw;

  try {
    const { sub, exp } = verifyAccessToken(token);
    const expiresAt = exp ? exp * 1000 : Date.now();
    const user = await prisma.user.findUnique({
      where: { id: sub },
      select: { id: true, name: true, avatarUrl: true },
    });
    if (!user) {
      next(new Error('UNAUTHORIZED: user no longer exists'));
      return;
    }

    // The connection handler logs the accepted socket — no need to log it twice.
    socket.user = user;
    socket.data.userId = user.id;
    socket.data.tokenExpiresAt = expiresAt;
    next();
  } catch (err) {
    logger.debug({ err, socketId: socket.id }, 'Socket auth rejected');
    next(new Error('UNAUTHORIZED: invalid token'));
  }
}

/** Identity accessor — throws if called outside an authenticated handler. */
export function requireSocketUser(socket: Socket): SocketUser {
  if (!socket.user) throw new Error('Socket is not authenticated');
  return socket.user;
}

/**
 * A long-lived socket must not outlive the token that opened it. Without this
 * check a connection authenticated once keeps host powers indefinitely, long
 * after the access token expired and even after the user signed out.
 *
 * The client answers TOKEN_EXPIRED by refreshing and reconnecting.
 */
export function assertTokenStillValid(socket: Socket): void {
  const expiresAt = socket.data.tokenExpiresAt;
  if (typeof expiresAt === 'number' && Date.now() >= expiresAt) {
    throw new AppError(401, 'TOKEN_EXPIRED', 'Your session expired — reconnecting');
  }
}
