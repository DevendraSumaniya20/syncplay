import { roomChannel } from './socket.events';
import type { AppServer } from './socket.types';

/**
 * Force every socket belonging to one user out of a room's channel.
 *
 * Removing the database row is not enough: a kicked member's socket stays
 * subscribed to the channel and keeps receiving playback broadcasts. Uses
 * fetchSockets so it also reaches sockets held by other server instances.
 */
export async function evictUserFromRoom(
  io: AppServer,
  roomId: string,
  userId: string,
): Promise<number> {
  const channel = roomChannel(roomId);
  const sockets = await io.in(channel).fetchSockets();

  let evicted = 0;
  for (const socket of sockets) {
    if (socket.data.userId !== userId) continue;
    socket.leave(channel);
    socket.data.roomId = undefined;
    evicted += 1;
  }

  return evicted;
}
