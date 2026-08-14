import type { NextFunction, Request, Response } from 'express';
import { getUserId } from '../../middleware/auth';
import { roomChannel } from '../../sockets/socket.events';
import { getIO } from '../../sockets/socket.server';
import * as roomService from '../rooms/room.service';
import * as playbackService from './playback.service';
import { toTrackDTO } from './playback.socket';

export async function setTrack(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const roomId = req.params.roomId as string;
    await roomService.assertHost(roomId, getUserId(req));

    const { autoplay = true, ...track } = req.body;
    const result = await playbackService.changeTrack(roomId, track, autoplay);
    const message = { playback: result.playback, track: toTrackDTO(result.track) };

    getIO().to(roomChannel(roomId)).emit('playback:track-changed', message);
    res.status(201).json(message);
  } catch (err) {
    next(err);
  }
}

export async function getTrack(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const roomId = req.params.roomId as string;
    await roomService.assertMembership(roomId, getUserId(req));

    const [track, playback] = await Promise.all([
      playbackService.getCurrentTrack(roomId),
      playbackService.getProjectedState(roomId),
    ]);

    res.json({
      track: track ? toTrackDTO(track) : null,
      playback,
      serverTime: Date.now(),
    });
  } catch (err) {
    next(err);
  }
}
