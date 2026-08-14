import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clampPosition, projectState, type StoredPlaybackState } from './playback.projection';

const base = (overrides: Partial<StoredPlaybackState> = {}): StoredPlaybackState => ({
  trackId: 'track-1',
  source: 'youtube',
  externalId: 'dQw4w9WgXcQ',
  position: 92.4,
  isPlaying: true,
  serverTimestamp: 1_786_614_320_000,
  duration: 240,
  ...overrides,
});

test('a playing track advances with the wall clock', () => {
  const state = base();
  const projected = projectState(state, state.serverTimestamp + 3_000);

  assert.equal(projected.position, 95.4);
  assert.equal(projected.isPlaying, true);
  assert.equal(projected.serverTimestamp, state.serverTimestamp + 3_000);
});

test('a paused track holds its position', () => {
  const state = base({ isPlaying: false, position: 124.8 });
  const projected = projectState(state, state.serverTimestamp + 60_000);

  assert.equal(projected.position, 124.8);
  assert.equal(projected.isPlaying, false);
});

test('projection re-stamps serverTimestamp so clients measure from now', () => {
  const state = base();
  const now = state.serverTimestamp + 500;

  assert.equal(projectState(state, now).serverTimestamp, now);
});

test('a track played past its end stops at the duration', () => {
  const state = base({ position: 239, duration: 240 });
  const projected = projectState(state, state.serverTimestamp + 10_000);

  assert.equal(projected.position, 240);
  assert.equal(projected.isPlaying, false);
});

test('a track with unknown duration keeps advancing', () => {
  const state = base({ duration: null });
  const projected = projectState(state, state.serverTimestamp + 100_000);

  assert.equal(projected.position, 192.4);
  assert.equal(projected.isPlaying, true);
});

test('a clock that jumps backwards never rewinds playback', () => {
  const state = base();
  const projected = projectState(state, state.serverTimestamp - 5_000);

  assert.equal(projected.position, state.position);
});

test('clamp keeps a reported position inside the track', () => {
  const state = base({ duration: 240 });

  assert.equal(clampPosition(state, 300), 240);
  assert.equal(clampPosition(state, -5), 0);
  assert.equal(clampPosition(state, 120), 120);
  assert.equal(clampPosition(base({ duration: null }), 9_999), 9_999);
});

test('a late joiner lands at the host position, not zero (PRD §34)', () => {
  // Host started the track 150s ago at 0:00.
  const hostStartedAt = 1_786_614_000_000;
  const state = base({ position: 0, serverTimestamp: hostStartedAt, duration: 600 });

  const joinedAt = hostStartedAt + 150_000;
  assert.equal(projectState(state, joinedAt).position, 150);
});
