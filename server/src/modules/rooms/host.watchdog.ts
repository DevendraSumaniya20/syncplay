import { roomChannel } from '../../sockets/socket.events';
import type { AppServer } from '../../sockets/socket.types';
import { logger } from '../../utils/logger';
import { isUserOnline } from './room.presence';
import * as roomService from './room.service';

/**
 * Host disconnect handling (PRD §29).
 *
 * Handing the room to someone else the instant a host's socket drops would
 * punish a two-second tunnel or a screen lock — the common case on mobile is
 * that they are back before anyone notices. So the promotion waits out a grace
 * period and is cancelled if the host reappears.
 *
 * The timers are per-process. With several server instances the room is still
 * only promoted once (the promotion re-checks presence, which is shared in
 * Redis), but a host that reconnects to a *different* instance is covered by
 * the presence check rather than by cancellation.
 */
const GRACE_MS = 20_000;

const pending = new Map<string, NodeJS.Timeout>();

const key = (roomId: string, userId: string): string => `${roomId}:${userId}`;

export function scheduleHostTransfer(io: AppServer, roomId: string, hostUserId: string): void {
  cancelHostTransfer(roomId, hostUserId);

  const timer = setTimeout(() => {
    pending.delete(key(roomId, hostUserId));
    void promote(io, roomId, hostUserId);
  }, GRACE_MS);

  timer.unref();
  pending.set(key(roomId, hostUserId), timer);
}

export function cancelHostTransfer(roomId: string, hostUserId: string): void {
  const timer = pending.get(key(roomId, hostUserId));
  if (!timer) return;
  clearTimeout(timer);
  pending.delete(key(roomId, hostUserId));
}

async function promote(io: AppServer, roomId: string, hostUserId: string): Promise<void> {
  try {
    const room = await roomService.getRoomById(roomId);

    // Any of these means the promotion is no longer wanted.
    if (room.status === 'ended') return;
    if (room.hostUserId !== hostUserId) return;
    if (await isUserOnline(roomId, hostUserId)) return;

    const successor = await roomService.pickSuccessorHost(roomId, hostUserId);
    if (!successor) {
      logger.info(`host gone     ${room.code} — nobody left to promote`);
      return;
    }

    const updated = await roomService.forceTransferHost(roomId, successor);
    io.to(roomChannel(roomId)).emit('room:host-changed', {
      roomId,
      hostUserId: updated.hostUserId,
    });
    logger.info(`host moved    ${room.code} → ${successor}`);
  } catch (err) {
    logger.error({ err, roomId }, 'Host transfer failed');
  }
}

/** Test seam — lets a suite avoid waiting out the real grace period. */
export const HOST_GRACE_MS = GRACE_MS;
