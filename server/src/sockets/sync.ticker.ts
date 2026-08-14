import { getProjectedState } from '../modules/playback/playback.service';
import { logger } from '../utils/logger';
import type { AppServer } from './socket.types';

/**
 * Drift beacon (PRD §10). Clients compute their own position from the last
 * state message, but device clocks and player timings diverge over minutes.
 * A low-frequency broadcast of the authoritative position lets each client
 * decide whether to nudge or hard-seek — far cheaper than streaming position
 * updates every 50–100 ms, which the PRD explicitly rules out.
 */
const SYNC_INTERVAL_MS = 10_000;
const ROOM_CHANNEL_PREFIX = 'room:';

export function startSyncTicker(io: AppServer): () => void {
  const timer = setInterval(() => {
    void tick(io);
  }, SYNC_INTERVAL_MS);

  timer.unref();
  return () => clearInterval(timer);
}

async function tick(io: AppServer): Promise<void> {
  // Only channels this instance actually holds sockets for. Emitting via
  // `io.local` keeps a multi-instance deployment from sending N duplicate
  // beacons to the same client.
  const channels = [...io.of('/').adapter.rooms.keys()].filter(name =>
    name.startsWith(ROOM_CHANNEL_PREFIX),
  );

  for (const channel of channels) {
    const roomId = channel.slice(ROOM_CHANNEL_PREFIX.length);
    try {
      const state = await getProjectedState(roomId);
      if (!state?.isPlaying) continue;
      io.local.to(channel).emit('room:sync', state);
    } catch (err) {
      logger.debug({ err, roomId }, 'Sync beacon skipped');
    }
  }
}
