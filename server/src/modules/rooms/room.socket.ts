import { AppError } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { roomChannel, type RoomStatePayload } from '../../sockets/socket.events';
import { failSocket } from '../../sockets/socket.errors';
import { allowSocketEvent } from '../../sockets/socket.rateLimit';
import type { AppServer, AppSocket } from '../../sockets/socket.types';
import { requireSocketUser } from '../../sockets/socket.auth';
import { getProjectedState } from '../playback/playback.service';
import { cancelHostTransfer, scheduleHostTransfer } from './host.watchdog';
import { addPresence, removePresence } from './room.presence';
import { joinRoomSchema } from './room.schema';
import * as roomService from './room.service';

/** Builds the snapshot a client needs to render a room and align playback. */
export async function buildRoomState(roomId: string): Promise<RoomStatePayload> {
  const [room, members, playback] = await Promise.all([
    roomService.getRoomById(roomId),
    roomService.listMembers(roomId),
    getProjectedState(roomId),
  ]);

  return {
    room: roomService.toRoomDTO(room),
    members,
    // Projected to *now*, so a joiner starts at the room's current position
    // rather than where the track began (PRD §34).
    playback,
    serverTime: Date.now(),
  };
}

const fail = failSocket;

export function registerRoomHandlers(io: AppServer, socket: AppSocket): void {
  const user = requireSocketUser(socket);

  socket.on('room:join', async (payload, ack) => {
    try {
      if (!(await allowSocketEvent(socket.id, 'room:join', 10, 60))) {
        throw new AppError(429, 'TOO_MANY_REQUESTS', 'Slow down — too many join attempts');
      }

      const { code } = joinRoomSchema.parse(payload);
      const { room, isNewMember } = await roomService.joinRoomByCode(user.id, code);

      await socket.join(roomChannel(room.id));
      socket.data.roomId = room.id;

      const { becameOnline } = await addPresence(room.id, user.id, socket.id);
      // The host is back before the grace period elapsed — keep them host.
      cancelHostTransfer(room.id, user.id);

      const state = await buildRoomState(room.id);

      if (ack) ack({ ok: true, data: state });
      else socket.emit('room:state', state);

      const member = state.members.find(m => m.userId === user.id);
      if (member && isNewMember) {
        socket.to(roomChannel(room.id)).emit('room:user-joined', { roomId: room.id, member });
      } else if (becameOnline) {
        socket.to(roomChannel(room.id)).emit('room:user-online', { roomId: room.id, userId: user.id });
      }

      logger.info(
        `join         ${user.name} → ${room.code}  (${isNewMember ? 'new member' : 'reconnect'})`,
      );
    } catch (err) {
      fail(ack, socket, err);
    }
  });

  socket.on('room:sync-request', async (payload, ack) => {
    try {
      if (!(await allowSocketEvent(socket.id, 'room:sync-request', 30, 60))) {
        throw new AppError(429, 'TOO_MANY_REQUESTS', 'Too many sync requests');
      }

      const roomId = String(payload?.roomId ?? '');
      await roomService.assertMembership(roomId, user.id);

      // An ended room has no live state to hand back; without this a client
      // that reconnects afterwards would resume a room nobody is in.
      const room = await roomService.getRoomById(roomId);
      if (room.status === 'ended') throw new AppError(400, 'ROOM_ENDED', 'This room has ended');

      // A reconnecting socket is a different socket — re-register presence.
      if (!socket.rooms.has(roomChannel(roomId))) {
        await socket.join(roomChannel(roomId));
        socket.data.roomId = roomId;
        await addPresence(roomId, user.id, socket.id);
        cancelHostTransfer(roomId, user.id);
      }

      const state = await buildRoomState(roomId);
      if (ack) ack({ ok: true, data: state });
      else socket.emit('room:state', state);
    } catch (err) {
      fail(ack, socket, err);
    }
  });

  socket.on('room:heartbeat', async payload => {
    try {
      const roomId = String(payload?.roomId ?? '');
      if (socket.data.roomId !== roomId) return;
      if (!(await allowSocketEvent(socket.id, 'room:heartbeat', 12, 60))) return;
      await roomService.touchMember(roomId, user.id);
    } catch (err) {
      logger.debug({ err }, 'Heartbeat failed');
    }
  });

  socket.on('room:leave', async (payload, ack) => {
    try {
      const roomId = String(payload?.roomId ?? '');
      await roomService.assertMembership(roomId, user.id);
      await roomService.leaveRoom(roomId, user.id);
      await removePresence(roomId, user.id, socket.id);
      await socket.leave(roomChannel(roomId));
      socket.data.roomId = undefined;

      io.to(roomChannel(roomId)).emit('room:user-left', { roomId, userId: user.id });
      if (ack) ack({ ok: true, data: { ok: true } });
    } catch (err) {
      fail(ack, socket, err);
    }
  });

  socket.on('disconnect', async () => {
    const roomId = socket.data.roomId;
    if (!roomId) return;

    try {
      const { becameOffline } = await removePresence(roomId, user.id, socket.id);
      if (!becameOffline) return;

      await roomService.touchMember(roomId, user.id);
      io.to(roomChannel(roomId)).emit('room:user-offline', {
        roomId,
        userId: user.id,
        lastSeenAt: new Date().toISOString(),
      });

      // If the host is the one who vanished, start the clock on promoting a
      // successor — cancelled if they come back (PRD §29).
      const room = await roomService.getRoomById(roomId);
      if (room.status === 'active' && room.hostUserId === user.id) {
        scheduleHostTransfer(io, roomId, user.id);
      }
    } catch (err) {
      logger.error({ err, roomId, userId: user.id }, 'Presence cleanup failed on disconnect');
    }
  });
}
