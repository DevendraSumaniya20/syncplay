import { useCallback, useEffect, useRef, useState } from 'react';
import { SYNC } from '../config';
import { serverNow } from '../services/socket/socket';
import type { PlaybackState } from '../types/api';

export type SyncStatus = 'idle' | 'locked' | 'drifting' | 'correcting';

export interface PlayerHandle {
  getCurrentTime: () => Promise<number>;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
}

/**
 * Where the room should be right now, according to this device's best estimate
 * of the server clock. `serverNow()` — not `Date.now()` — is the whole point:
 * the difference between them is this phone's clock drift, and using the raw
 * local clock would fold that drift straight into the position.
 */
export function expectedPosition(playback: PlaybackState | null): number {
  if (!playback) return 0;
  if (!playback.isPlaying) return playback.position;

  const elapsedSeconds = Math.max(0, (serverNow() - playback.serverTimestamp) / 1000);
  return playback.position + elapsedSeconds;
}

interface SyncResult {
  /** Position to render, updated smoothly between server messages. */
  displayPosition: number;
  /** Signed difference between the room and this player, in milliseconds. */
  driftMs: number;
  status: SyncStatus;
}

/**
 * Keeps one player aligned with the room clock (PRD §10).
 *
 * YouTube only accepts discrete playback rates (0.25, 0.5, 1, 1.25 …), so the
 * gentle "speed up 2%" correction the PRD imagines is not available on this
 * source. Instead: ignore inaudible drift, surface medium drift honestly, and
 * hard-seek once the gap is genuinely noticeable. Yanking the player for every
 * 400ms wobble would be worse than the wobble.
 */
export function usePlaybackSync(
  playback: PlaybackState | null,
  player: React.RefObject<PlayerHandle | null>,
  isReady: boolean,
): SyncResult {
  const [displayPosition, setDisplayPosition] = useState(0);
  const [driftMs, setDriftMs] = useState(0);
  const [status, setStatus] = useState<SyncStatus>('idle');

  // Avoids stacking seeks: one correction needs a moment to take effect before
  // the next measurement is meaningful.
  const correctingUntil = useRef(0);

  useEffect(() => {
    if (!playback?.trackId) {
      setStatus('idle');
      setDisplayPosition(0);
      setDriftMs(0);
      return;
    }

    // Render smoothly between server messages without measuring the player.
    const renderTimer = setInterval(() => {
      setDisplayPosition(expectedPosition(playback));
    }, 250);

    setDisplayPosition(expectedPosition(playback));

    return () => clearInterval(renderTimer);
  }, [playback]);

  useEffect(() => {
    if (!isReady || !playback?.trackId || !playback.isPlaying) return;

    let cancelled = false;

    const compare = async (immediate: boolean): Promise<void> => {
      const handle = player.current;
      if (!handle || cancelled) return;

      try {
        const actual = await handle.getCurrentTime();
        const expected = expectedPosition(playback);
        const drift = expected - actual;
        if (cancelled) return;
        setDriftMs(drift * 1000);

        // A fresh state message is a decision the host just made. Honour it now
        // rather than sitting on the old position until the next tick — waiting
        // makes a seek look like a one-second freeze.
        if (!immediate && Date.now() < correctingUntil.current) {
          setStatus('correcting');
          return;
        }

        if (Math.abs(drift) >= SYNC.hardSeek) {
          handle.seekTo(expected, true);
          correctingUntil.current = Date.now() + 1_500;
          setStatus('correcting');
        } else if (Math.abs(drift) >= SYNC.deadband) {
          setStatus('drifting');
        } else {
          setStatus('locked');
        }
      } catch {
        // The player is not answering — a reload or a backgrounded webview.
        // The next tick will pick it up.
      }
    };

    void compare(true);
    const correctTimer = setInterval(() => void compare(false), SYNC.checkIntervalMs);

    return () => {
      cancelled = true;
      clearInterval(correctTimer);
    };
  }, [isReady, playback, player]);

  /**
   * A pause carries the exact position the host stopped at. The correction
   * loop only runs while playing, so without this the player would sit
   * wherever it happened to be and only snap into place on resume.
   */
  useEffect(() => {
    if (!isReady || !playback?.trackId || playback.isPlaying) return;
    setStatus('idle');

    let cancelled = false;
    void (async () => {
      try {
        const actual = await player.current?.getCurrentTime();
        if (cancelled || actual === undefined) return;
        if (Math.abs(playback.position - actual) >= SYNC.deadband) {
          player.current?.seekTo(playback.position, true);
        }
      } catch {
        // Player unavailable; resuming will realign it.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isReady, playback, player]);

  return { displayPosition, driftMs, status };
}

/** Snaps the player to the room the moment a new state arrives. */
export function useHardResync(
  playback: PlaybackState | null,
  player: React.RefObject<PlayerHandle | null>,
  isReady: boolean,
): () => void {
  return useCallback(() => {
    if (!isReady || !playback?.trackId) return;
    player.current?.seekTo(expectedPosition(playback), true);
  }, [isReady, playback, player]);
}
