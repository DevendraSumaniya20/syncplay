/**
 * Two-client synchronization smoke test — the PRD §34 acceptance criteria,
 * driven against a running server. Not part of `npm test`: it needs the
 * server, PostgreSQL and Redis to be up.
 *
 *   npm run dev            # in one terminal
 *   npx tsx scripts/sync-e2e.ts
 */
import assert from 'node:assert/strict';
import { io, type Socket } from 'socket.io-client';

const BASE = process.env.BASE_URL ?? 'http://localhost:4000';
const stamp = Date.now();

let passed = 0;
let failed = 0;

function check(label: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`  ok   ${label}`);
  } catch (err) {
    failed += 1;
    console.log(`  FAIL ${label}`);
    console.log(`       ${err instanceof Error ? err.message : String(err)}`);
  }
}

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

async function api<T>(path: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const { token, ...rest } = init;
  const res = await fetch(`${BASE}${path}`, {
    ...rest,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(rest.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new Error(`${init.method ?? 'GET'} ${path} -> ${res.status} ${await res.text()}`);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

interface AuthResponse {
  user: { id: string; name: string };
  tokens: { accessToken: string; refreshToken: string };
}

async function registerUser(name: string): Promise<AuthResponse> {
  return api<AuthResponse>('/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name,
      email: `${name.toLowerCase()}.${stamp}@example.com`,
      password: 'correct-horse-battery',
    }),
  });
}

function connect(token: string): Promise<Socket> {
  const socket = io(BASE, { auth: { token }, transports: ['websocket'] });
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

/** Emit with ack, unwrapping the {ok, data|error} envelope. */
function request<T>(socket: Socket, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${event} timed out`)), 5_000);
    socket.emit(event, payload, (response: { ok: boolean; data?: T; error?: unknown }) => {
      clearTimeout(timer);
      if (response?.ok) resolve(response.data as T);
      else reject(new Error(JSON.stringify(response?.error)));
    });
  });
}

function waitFor<T>(socket: Socket, event: string, timeoutMs = 5_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no ${event} within ${timeoutMs}ms`)), timeoutMs);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

async function main(): Promise<void> {
  console.log(`\nSyncPlay two-client sync test -> ${BASE}\n`);

  // --- setup -------------------------------------------------------------
  const host = await registerUser(`Host${stamp}`);
  const guest = await registerUser(`Guest${stamp}`);
  console.log('Registered host and guest');

  const { room } = await api<{ room: { id: string; code: string } }>('/api/v1/rooms', {
    method: 'POST',
    token: host.tokens.accessToken,
    body: JSON.stringify({ name: 'Friday Music', isPrivate: true, maxUsers: 10 }),
  });
  console.log(`Room ${room.code} created\n`);

  const hostSocket = await connect(host.tokens.accessToken);
  const guestSocket = await connect(guest.tokens.accessToken);

  // --- clock offset ------------------------------------------------------
  console.log('Clock alignment');
  const t0 = Date.now();
  const pong = await new Promise<{ serverTime: number }>(resolve =>
    hostSocket.emit('time:ping', t0, resolve),
  );
  const t1 = Date.now();
  const rtt = t1 - t0;
  const offset = pong.serverTime + rtt / 2 - t1;
  check('time:ping returns a usable server clock', () => {
    assert.ok(Number.isFinite(offset), 'offset must be finite');
    assert.ok(Math.abs(offset) < 60_000, `offset ${offset}ms is implausible for localhost`);
  });
  console.log(`       rtt=${rtt}ms offset=${offset.toFixed(1)}ms\n`);

  // --- host joins and loads a track --------------------------------------
  console.log('Host session');
  await request(hostSocket, 'room:join', { code: room.code });

  const guestJoined = waitFor<{ member: { name: string } }>(hostSocket, 'room:user-joined');

  await request(hostSocket, 'playback:change-track', {
    roomId: room.id,
    track: {
      source: 'youtube',
      externalId: 'dQw4w9WgXcQ',
      title: 'Example Song',
      artist: 'Example Artist',
      duration: 240,
    },
    autoplay: true,
  });
  check('host can load a track', () => assert.ok(true));

  // --- the acceptance criterion: a late joiner starts mid-track ----------
  const LATE_JOIN_DELAY_MS = 3_000;
  console.log(`\nLate join after ${LATE_JOIN_DELAY_MS / 1000}s of playback`);
  await sleep(LATE_JOIN_DELAY_MS);

  const state = await request<{
    playback: { position: number; isPlaying: boolean; serverTimestamp: number } | null;
    members: unknown[];
  }>(guestSocket, 'room:join', { code: room.code });

  check('joiner receives playback state', () => assert.ok(state.playback, 'playback was null'));
  check('joiner does NOT start from 00:00 (PRD §34)', () => {
    const position = state.playback!.position;
    assert.ok(position >= 2.5, `expected >= 2.5s, got ${position.toFixed(3)}s`);
    assert.ok(position < 5, `expected < 5s, got ${position.toFixed(3)}s`);
  });
  check('joiner sees both members', () => assert.equal(state.members.length, 2));

  const joinNotice = await guestJoined;
  check('host is notified of the join', () =>
    assert.equal(joinNotice.member.name, guest.user.name),
  );
  console.log(`       guest joined at ${state.playback!.position.toFixed(3)}s\n`);

  // --- host controls propagate ------------------------------------------
  console.log('Host controls');
  const pauseSeen = waitFor<{ position: number; isPlaying: boolean }>(guestSocket, 'playback:pause');
  await request(hostSocket, 'playback:pause', { roomId: room.id, position: 5.0 });
  const pausePayload = await pauseSeen;
  check('pause reaches the other client', () => {
    assert.equal(pausePayload.isPlaying, false);
    assert.equal(pausePayload.position, 5);
  });

  const seekSeen = waitFor<{ position: number }>(guestSocket, 'playback:seek');
  await request(hostSocket, 'playback:seek', { roomId: room.id, position: 120.5 });
  const seekPayload = await seekSeen;
  check('seek reaches the other client at the requested position', () =>
    assert.equal(seekPayload.position, 120.5),
  );

  const playSeen = waitFor<{ isPlaying: boolean }>(guestSocket, 'playback:play');
  await request(hostSocket, 'playback:play', { roomId: room.id, position: 120.5 });
  const playPayload = await playSeen;
  check('play reaches the other client', () => assert.equal(playPayload.isPlaying, true));

  // --- authorization -----------------------------------------------------
  console.log('\nAuthorization');
  await assert.rejects(
    () => request(guestSocket, 'playback:pause', { roomId: room.id, position: 10 }),
    /FORBIDDEN/,
    'a non-host must not be able to pause',
  );
  check('non-host cannot control playback (PRD §26)', () => assert.ok(true));

  const clamped = await request<{ position: number }>(hostSocket, 'playback:seek', {
    roomId: room.id,
    position: 9_999,
  });
  check('seek past the end is clamped to the duration', () => assert.equal(clamped.position, 240));

  // --- drift beacon ------------------------------------------------------
  console.log('\nDrift correction');
  await request(hostSocket, 'playback:seek', { roomId: room.id, position: 30 });
  await request(hostSocket, 'playback:play', { roomId: room.id, position: 30 });

  const beacon = await waitFor<{ position: number; serverTimestamp: number }>(
    guestSocket,
    'room:sync',
    15_000,
  );
  check('room:sync beacon arrives while playing', () => {
    assert.ok(beacon.position > 30, `beacon position ${beacon.position} did not advance past 30`);
  });

  // The client-side check from the README, run for real.
  const serverNow = Date.now() + offset;
  const expected = beacon.position + (serverNow - beacon.serverTimestamp) / 1000;
  check('projected position tracks the beacon within 300ms', () => {
    const drift = Math.abs(expected - beacon.position);
    assert.ok(drift < 0.3, `drift ${(drift * 1000).toFixed(0)}ms exceeds the soft-correct window`);
  });

  // --- reconnect ---------------------------------------------------------
  console.log('\nReconnect');
  const resynced = await request<{ playback: { position: number } | null }>(
    guestSocket,
    'room:sync-request',
    { roomId: room.id },
  );
  check('sync-request returns the live position', () => {
    assert.ok(resynced.playback, 'playback was null after resync');
    assert.ok(resynced.playback!.position >= 30, 'resync went backwards');
  });

  // --- presence ----------------------------------------------------------
  console.log('\nPresence');
  const offlineSeen = waitFor<{ userId: string }>(hostSocket, 'room:user-offline');
  guestSocket.disconnect();
  const offlinePayload = await offlineSeen;
  check('host is told when the guest goes offline', () =>
    assert.equal(offlinePayload.userId, guest.user.id),
  );

  // --- teardown ----------------------------------------------------------
  await api(`/api/v1/rooms/${room.id}`, { method: 'DELETE', token: host.tokens.accessToken });
  hostSocket.disconnect();

  console.log(`\n${passed} passed, ${failed} failed\n`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(err => {
  console.error('\nHarness crashed:', err);
  process.exit(1);
});
