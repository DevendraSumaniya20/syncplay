import type { Server as HttpServer } from 'node:http';
import { createAdapter } from '@socket.io/redis-adapter';
import { Server as IOServer } from 'socket.io';
import { env } from '../config/env';
import { registerChatHandlers } from '../modules/chat/chat.socket';
import { registerDirectMessageHandlers } from '../modules/messages/dm.socket';
import { registerPlaybackHandlers } from '../modules/playback/playback.socket';
import { registerRequestHandlers } from '../modules/requests/request.socket';
import { registerRoomHandlers } from '../modules/rooms/room.socket';
import { redisPub, redisSub } from '../redis/client';
import { logger } from '../utils/logger';
import { socketAuthMiddleware } from './socket.auth';
import { userChannel } from './socket.events';
import { startSyncTicker } from './sync.ticker';
import type { AppServer, AppSocket } from './socket.types';

let io: AppServer | null = null;
let stopSyncTicker: (() => void) | null = null;

export function createSocketServer(httpServer: HttpServer): AppServer {
  io = new IOServer(httpServer, {
    cors: { origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(','), credentials: true },
    // Mobile clients drop in and out of network — give them room to reconnect
    // before the server tears down presence.
    pingInterval: 20_000,
    pingTimeout: 25_000,
  }) as AppServer;

  // Redis adapter so playback broadcasts reach clients on every server instance.
  io.adapter(createAdapter(redisPub, redisSub));

  io.use(socketAuthMiddleware);
  stopSyncTicker = startSyncTicker(io);

  io.on('connection', (socket: AppSocket) => {
    logger.info(`connected    ${socket.user?.name ?? 'unknown'}  (${socket.id})`);

    // Joined before any room, so the server can reach this person whether or
    // not they are currently listening to anything.
    if (socket.user) void socket.join(userChannel(socket.user.id));

    // Round-trip clock probe: the client uses this to estimate network latency
    // and server-clock offset before applying any playback position.
    socket.on('time:ping', (clientSentAt, ack) => {
      const response = { clientSentAt, serverTime: Date.now() };
      if (typeof ack === 'function') ack(response);
      else socket.emit('time:pong', response);
    });

    registerRoomHandlers(io as AppServer, socket);
    registerPlaybackHandlers(io as AppServer, socket);
    registerChatHandlers(io as AppServer, socket);
    registerDirectMessageHandlers(io as AppServer, socket);
    registerRequestHandlers(io as AppServer, socket);

    socket.on('disconnect', reason => {
      logger.info(`disconnected ${socket.user?.name ?? 'unknown'}  (${reason})`);
    });
  });

  return io;
}

export function getIO(): AppServer {
  if (!io) throw new Error('Socket server has not been initialised');
  return io;
}

export async function closeSocketServer(): Promise<void> {
  stopSyncTicker?.();
  stopSyncTicker = null;
  if (!io) return;
  await io.close();
  io = null;
}
