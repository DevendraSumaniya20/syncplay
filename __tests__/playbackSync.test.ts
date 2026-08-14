import { expectedPosition } from '../src/hooks/usePlaybackSync';
import * as socket from '../src/services/socket/socket';
import type { PlaybackState } from '../src/types/api';

jest.mock('../src/services/socket/socket', () => ({
  serverNow: jest.fn(),
}));

const serverNow = socket.serverNow as jest.MockedFunction<typeof socket.serverNow>;

const state = (overrides: Partial<PlaybackState> = {}): PlaybackState => ({
  trackId: 'track-1',
  source: 'youtube',
  externalId: 'dQw4w9WgXcQ',
  position: 92.4,
  isPlaying: true,
  serverTimestamp: 1_786_614_320_000,
  ...overrides,
});

describe('expectedPosition', () => {
  it('advances a playing track by elapsed server time', () => {
    const playback = state();
    serverNow.mockReturnValue(playback.serverTimestamp + 3_000);

    expect(expectedPosition(playback)).toBeCloseTo(95.4, 3);
  });

  it('holds a paused track wherever the host left it', () => {
    const playback = state({ isPlaying: false, position: 124.8 });
    serverNow.mockReturnValue(playback.serverTimestamp + 60_000);

    expect(expectedPosition(playback)).toBe(124.8);
  });

  it('returns 0 when nothing is loaded', () => {
    serverNow.mockReturnValue(Date.now());
    expect(expectedPosition(null)).toBe(0);
  });

  it('never rewinds if the clock estimate jumps backwards', () => {
    const playback = state();
    serverNow.mockReturnValue(playback.serverTimestamp - 5_000);

    expect(expectedPosition(playback)).toBe(playback.position);
  });

  it('uses the corrected server clock, not the device clock', () => {
    // A device whose clock is 8 seconds fast. Using Date.now() directly would
    // put this listener 8s ahead of everyone else in the room.
    const playback = state({ position: 0 });
    const trueServerTime = playback.serverTimestamp + 10_000;
    serverNow.mockReturnValue(trueServerTime);

    expect(expectedPosition(playback)).toBeCloseTo(10, 3);
    expect(serverNow).toHaveBeenCalled();
  });
});
