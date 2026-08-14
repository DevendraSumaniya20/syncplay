import { AppError } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { roomChannel, userChannel } from '../../sockets/socket.events';
import { failSocket } from '../../sockets/socket.errors';
import { allowSocketEvent } from '../../sockets/socket.rateLimit';
import { assertTokenStillValid, requireSocketUser } from '../../sockets/socket.auth';
import type { AppServer, AppSocket } from '../../sockets/socket.types';
import { toTrackDTO } from '../playback/playback.socket';
import * as roomService from '../rooms/room.service';
import * as requestService from './request.service';
import { createRequestSchema, resolveRequestSchema } from './request.schema';

const fail = failSocket;

export function registerRequestHandlers(io: AppServer, socket: AppSocket): void {
  const user = requireSocketUser(socket);

  socket.on('request:create', async (payload, ack) => {
    try {
      assertTokenStillValid(socket);
      if (!(await allowSocketEvent(socket.id, 'request:create', 10, 60))) {
        throw new AppError(429, 'TOO_MANY_REQUESTS', 'Too many requests in a row');
      }

      const input = createRequestSchema.parse(payload);
      const request = await requestService.createRequest(user.id, input);

      // Sent to the host by user channel rather than to the room: a pending
      // request is only actionable by one person, and everyone else seeing it
      // would imply it is up for discussion.
      const room = await roomService.getRoomById(input.roomId);
      io.to(userChannel(room.hostUserId)).emit('request:new', request);

      if (ack) ack({ ok: true, data: request });
      logger.info(`request      ${user.name} → "${request.track.title}"`);
    } catch (err) {
      fail(ack, socket, err);
    }
  });

  socket.on('request:resolve', async (payload, ack) => {
    try {
      assertTokenStillValid(socket);
      if (!(await allowSocketEvent(socket.id, 'request:resolve', 60, 60))) {
        throw new AppError(429, 'TOO_MANY_REQUESTS', 'Slow down');
      }

      const { roomId, requestId, accept } = resolveRequestSchema.parse(payload);
      const { request, playback } = await requestService.resolveRequest(
        user.id,
        roomId,
        requestId,
        accept,
      );

      // The whole room hears the outcome — the person who asked most of all,
      // and an accepted request is a track change everyone has to follow.
      io.to(roomChannel(roomId)).emit('request:resolved', request);
      if (playback) {
        io.to(roomChannel(roomId)).emit('playback:track-changed', {
          playback: playback.playback,
          track: toTrackDTO(playback.track),
        });
      }

      if (ack) ack({ ok: true, data: request });
    } catch (err) {
      fail(ack, socket, err);
    }
  });
}
