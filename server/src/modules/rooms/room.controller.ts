import type { NextFunction, Request, Response } from 'express';
import { getUserId } from '../../middleware/auth';
import { roomChannel } from '../../sockets/socket.events';
import { getIO } from '../../sockets/socket.server';
import { evictUserFromRoom } from '../../sockets/socket.rooms';
import { clearState } from '../playback/playback.service';
import { clearRoomPresence, clearUserPresence } from './room.presence';
import * as roomService from './room.service';

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const room = await roomService.createRoom(getUserId(req), req.body);
    res.status(201).json({ room });
  } catch (err) {
    next(err);
  }
}

export async function join(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const { room } = await roomService.joinRoomByCode(userId, req.body.code);
    res.json({ room: roomService.toRoomDTO(room), members: await roomService.listMembers(room.id) });
  } catch (err) {
    next(err);
  }
}

export async function getOne(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const roomId = req.params.roomId as string;
    const userId = getUserId(req);
    await roomService.assertMembership(roomId, userId);
    const room = await roomService.getRoomById(roomId);
    res.json({
      room: roomService.toRoomDTO(room),
      members: await roomService.listMembers(roomId),
      serverTime: Date.now(),
    });
  } catch (err) {
    next(err);
  }
}

export async function members(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const roomId = req.params.roomId as string;
    await roomService.assertMembership(roomId, getUserId(req));
    res.json({ members: await roomService.listMembers(roomId) });
  } catch (err) {
    next(err);
  }
}

export async function kick(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const roomId = req.params.roomId as string;
    const targetUserId = req.params.userId as string;
    await roomService.removeMember(roomId, getUserId(req), targetUserId);

    // Order matters: tell the room first, then cut the removed member off, so
    // their own client still receives the event explaining why.
    getIO().to(roomChannel(roomId)).emit('room:user-left', { roomId, userId: targetUserId });
    await evictUserFromRoom(getIO(), roomId, targetUserId);
    await clearUserPresence(roomId, targetUserId);

    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function transferHost(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const roomId = req.params.roomId as string;
    const room = await roomService.transferHost(roomId, getUserId(req), req.body.userId);

    getIO()
      .to(roomChannel(roomId))
      .emit('room:host-changed', { roomId, hostUserId: room.hostUserId });
    res.json({ room });
  } catch (err) {
    next(err);
  }
}

export async function end(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const roomId = req.params.roomId as string;
    const room = await roomService.endRoom(roomId, getUserId(req));

    getIO().to(roomChannel(roomId)).emit('room:ended', { roomId });
    await clearRoomPresence(roomId);
    // An ended room keeps nothing live: no channel, no presence, no playback
    // state left behind for a reconnecting client to resume from.
    await clearState(roomId);
    getIO().socketsLeave(roomChannel(roomId));

    res.json({ room });
  } catch (err) {
    next(err);
  }
}
