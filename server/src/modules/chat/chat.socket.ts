import { AppError } from '../../utils/errors';
import { roomChannel } from '../../sockets/socket.events';
import { failSocket } from '../../sockets/socket.errors';
import { allowSocketEvent } from '../../sockets/socket.rateLimit';
import { assertTokenStillValid, requireSocketUser } from '../../sockets/socket.auth';
import type { AppServer, AppSocket } from '../../sockets/socket.types';
import * as roomService from '../rooms/room.service';
import * as chatService from './chat.service';
import { sendMessageSchema, typingSchema } from './chat.schema';

const fail = failSocket;

export function registerChatHandlers(io: AppServer, socket: AppSocket): void {
  const user = requireSocketUser(socket);

  socket.on('chat:send', async (payload, ack) => {
    try {
      assertTokenStillValid(socket);

      // Chat is the first endpoint in this app where a bored user can generate
      // unbounded rows, so the ceiling is lower than playback's.
      if (!(await allowSocketEvent(socket.id, 'chat:send', 30, 60))) {
        throw new AppError(429, 'TOO_MANY_REQUESTS', 'Slow down — too many messages');
      }

      const input = sendMessageSchema.parse(payload);
      const message = await chatService.sendMessage(user.id, input);

      // Broadcast to everyone including the sender: the message the room sees
      // is the stored one, with the server's id and timestamp on it, and a
      // sender who rendered their own copy optimistically needs to reconcile
      // against exactly that.
      io.to(roomChannel(input.roomId)).emit('chat:message', message);
      if (ack) ack({ ok: true, data: message });
    } catch (err) {
      fail(ack, socket, err);
    }
  });

  /**
   * Never persisted, never acked. Typing is only interesting for the two
   * seconds it is true, and a client that misses one has lost nothing.
   */
  socket.on('chat:typing', async payload => {
    try {
      if (!(await allowSocketEvent(socket.id, 'chat:typing', 60, 60))) return;

      const { roomId } = typingSchema.parse(payload);
      if (socket.data.roomId !== roomId) return;
      await roomService.assertMembership(roomId, user.id);

      socket.to(roomChannel(roomId)).emit('chat:typing', {
        roomId,
        userId: user.id,
        name: user.name,
      });
    } catch {
      // A dropped typing indicator is not worth an error round trip.
    }
  });
}
