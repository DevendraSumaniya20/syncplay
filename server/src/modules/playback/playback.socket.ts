import type { Track } from '@prisma/client';
import { AppError } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { roomChannel, type TrackDTO } from '../../sockets/socket.events';
import { failSocket } from '../../sockets/socket.errors';
import { allowSocketEvent } from '../../sockets/socket.rateLimit';
import { assertTokenStillValid, requireSocketUser } from '../../sockets/socket.auth';
import type { AppServer, AppSocket } from '../../sockets/socket.types';
import * as roomService from '../rooms/room.service';
import * as playbackService from './playback.service';
import {
  changeTrackSchema,
  pauseSchema,
  playSchema,
  reportDurationSchema,
  seekSchema,
} from './playback.schema';

export function toTrackDTO(track: Track): TrackDTO {
  return {
    id: track.id,
    source: track.source,
    externalId: track.externalId,
    title: track.title,
    artist: track.artist,
    artworkUrl: track.artworkUrl,
    duration: track.duration,
  };
}

const fail = failSocket;

/**
 * Every handler re-checks host ownership against the database. The socket's
 * identity comes from the verified JWT; the room and role never come from the
 * client (PRD §25/§26).
 */
export function registerPlaybackHandlers(io: AppServer, socket: AppSocket): void {
  const user = requireSocketUser(socket);

  const guard = async (event: string, limit: number, roomId: string): Promise<void> => {
    assertTokenStillValid(socket);
    if (!(await allowSocketEvent(socket.id, event, limit, 60))) {
      throw new AppError(429, 'TOO_MANY_REQUESTS', `Too many ${event} events`);
    }
    await roomService.assertHost(roomId, user.id);
  };

  socket.on('playback:play', async (payload, ack) => {
    try {
      const { roomId, position } = playSchema.parse(payload);
      await guard('playback:play', 60, roomId);

      const state = await playbackService.play(roomId, position);
      logger.info(`play         ${user.name} at ${state.position.toFixed(1)}s`);
      io.to(roomChannel(roomId)).emit('playback:play', state);
      if (ack) ack({ ok: true, data: state });
    } catch (err) {
      fail(ack, socket, err);
    }
  });

  socket.on('playback:pause', async (payload, ack) => {
    try {
      const { roomId, position } = pauseSchema.parse(payload);
      await guard('playback:pause', 60, roomId);

      const state = await playbackService.pause(roomId, position);
      logger.info(`pause        ${user.name} at ${state.position.toFixed(1)}s`);
      io.to(roomChannel(roomId)).emit('playback:pause', state);
      if (ack) ack({ ok: true, data: state });
    } catch (err) {
      fail(ack, socket, err);
    }
  });

  socket.on('playback:seek', async (payload, ack) => {
    try {
      const { roomId, position } = seekSchema.parse(payload);
      // Scrubbing a progress bar fires many seeks — allow a higher ceiling.
      await guard('playback:seek', 120, roomId);

      const state = await playbackService.seek(roomId, position);
      logger.info(`seek         ${user.name} → ${state.position.toFixed(1)}s`);
      io.to(roomChannel(roomId)).emit('playback:seek', state);
      if (ack) ack({ ok: true, data: state });
    } catch (err) {
      fail(ack, socket, err);
    }
  });

  socket.on('playback:report-duration', async (payload, ack) => {
    try {
      const { roomId, trackId, duration } = reportDurationSchema.parse(payload);
      await guard('playback:report-duration', 30, roomId);

      const state = await playbackService.reportDuration(roomId, trackId, duration);
      // Null means the report was about a track the room has already moved on
      // from, or told us nothing new. Either way there is nothing to broadcast.
      if (state) io.to(roomChannel(roomId)).emit('playback:seek', state);
      if (ack) ack({ ok: true, data: state });
    } catch (err) {
      fail(ack, socket, err);
    }
  });

  socket.on('playback:change-track', async (payload, ack) => {
    try {
      const parsed = changeTrackSchema.parse(payload);
      await guard('playback:change-track', 30, parsed.roomId);

      const result = await playbackService.changeTrack(
        parsed.roomId,
        parsed.track,
        parsed.autoplay,
      );
      const message = { playback: result.playback, track: toTrackDTO(result.track) };

      io.to(roomChannel(parsed.roomId)).emit('playback:track-changed', message);
      if (ack) ack({ ok: true, data: message });

      logger.info(`track        ${user.name} → "${result.track.title}"`);
    } catch (err) {
      fail(ack, socket, err);
    }
  });
}
