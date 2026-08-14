import { AppError } from '../../utils/errors';
import { userChannel } from '../../sockets/socket.events';
import { failSocket } from '../../sockets/socket.errors';
import { allowSocketEvent } from '../../sockets/socket.rateLimit';
import { assertTokenStillValid, requireSocketUser } from '../../sockets/socket.auth';
import type { AppServer, AppSocket } from '../../sockets/socket.types';
import * as dmService from './dm.service';
import { sendDirectMessageSchema, typingSchema } from './dm.schema';

const fail = failSocket;

export function registerDirectMessageHandlers(io: AppServer, socket: AppSocket): void {
  const user = requireSocketUser(socket);

  socket.on('dm:send', async (payload, ack) => {
    try {
      assertTokenStillValid(socket);
      if (!(await allowSocketEvent(socket.id, 'dm:send', 60, 60))) {
        throw new AppError(429, 'TOO_MANY_REQUESTS', 'Slow down — too many messages');
      }

      const { toUserId, body } = sendDirectMessageSchema.parse(payload);
      const message = await dmService.sendMessage(user.id, toUserId, body);

      /*
       * To both people, by user channel rather than a room.
       *
       * The recipient may have the thread open, the conversation list open, or
       * nothing open at all — the channel reaches them in every case. The
       * sender gets it too, on all their devices, and because the delivered
       * copy is the stored one an optimistic bubble has something real to
       * reconcile against.
       */
      io.to(userChannel(toUserId)).emit('dm:message', message);
      io.to(userChannel(user.id)).emit('dm:message', message);

      if (ack) ack({ ok: true, data: message });
    } catch (err) {
      fail(ack, socket, err);
    }
  });

  /** Never persisted, never acked — true for two seconds and then not. */
  socket.on('dm:typing', async payload => {
    try {
      if (!(await allowSocketEvent(socket.id, 'dm:typing', 120, 60))) return;

      const { toUserId } = typingSchema.parse(payload);
      io.to(userChannel(toUserId)).emit('dm:typing', { userId: user.id, name: user.name });
    } catch {
      // A dropped typing indicator is not worth an error round trip.
    }
  });
}
