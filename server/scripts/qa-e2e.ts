/**
 * QA regression suite. Every case here corresponds to a numbered case in
 * docs/QA-PLAN.md and, where it found a defect, guards that fix.
 *
 * Needs a running server, PostgreSQL and Redis:
 *   npm run dev
 *   npm run test:qa
 */
import assert from 'node:assert/strict';
import { io, type Socket } from 'socket.io-client';

const BASE = process.env.BASE_URL ?? 'http://localhost:4000';
const stamp = Date.now();

let passed = 0;
let failed = 0;
const failures: string[] = [];

async function check(label: string, fn: () => Promise<void> | void): Promise<void> {
  try {
    await fn();
    passed += 1;
    console.log(`  ok   ${label}`);
  } catch (err) {
    failed += 1;
    failures.push(label);
    console.log(`  FAIL ${label}`);
    console.log(`       ${err instanceof Error ? err.message : String(err)}`);
  }
}

function section(title: string): void {
  console.log(`\n${title}`);
}

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

async function api<T>(
  path: string,
  init: RequestInit & { token?: string } = {},
): Promise<{ status: number; body: T }> {
  const { token, ...rest } = init;
  const res = await fetch(`${BASE}${path}`, {
    ...rest,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(rest.headers ?? {}),
    },
  });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : undefined) as T };
}

interface Auth {
  user: { id: string; name: string };
  tokens: { accessToken: string; refreshToken: string };
}

/**
 * Registration is rate limited to 10/min per IP, and this suite needs several
 * accounts. Back off and retry rather than fighting the limiter — being
 * throttled is correct behaviour, not a failure to route around.
 */
async function makeUser(tag: string): Promise<Auth> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { status, body } = await api<Auth>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: `${tag}${stamp}`,
        email: `${tag}.${stamp}@example.com`,
        password: 'correct-horse-battery',
      }),
    });

    if (status === 201) return body;
    if (status !== 429) throw new Error(`register ${tag} failed: ${status}`);

    const waitMs = 20_000;
    console.log(`       (rate limited creating ${tag}, waiting ${waitMs / 1000}s)`);
    await sleep(waitMs);
  }
  throw new Error(`register ${tag} failed: still rate limited after retries`);
}

function connect(token: string): Promise<Socket> {
  const socket = io(BASE, { auth: { token }, transports: ['websocket'], reconnection: false });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('socket connect timed out')), 8_000);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('connect_error', err => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function request<T>(socket: Socket, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${event} timed out`)), 8_000);
    socket.emit(event, payload, (response: { ok: boolean; data?: T; error?: { message: string } }) => {
      clearTimeout(timer);
      if (response?.ok) resolve(response.data as T);
      else reject(new Error(response?.error?.message ?? 'request failed'));
    });
  });
}

/** Resolves with the payload if the event lands in time, otherwise null. */
function maybe<T>(socket: Socket, event: string, ms: number): Promise<T | null> {
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      resolve(null);
    }, ms);
    const handler = (payload: T): void => {
      clearTimeout(timer);
      resolve(payload);
    };
    socket.once(event, handler);
  });
}

/**
 * A per-run external id. Tracks are keyed by (source, externalId), so reusing
 * a real video id would carry duration and metadata across runs and make the
 * duration cases pass or fail depending on what ran before them.
 */
const YT = { source: 'youtube' as const, externalId: `qa-${stamp}`, title: 'QA Track' };

async function main(): Promise<void> {
  console.log(`\nSyncPlay QA regression suite -> ${BASE}\n`);

  const host = await makeUser('host');
  const guest = await makeUser('guest');
  const stranger = await makeUser('stranger');

  // ---------------------------------------------------------------- AUTH ---
  section('Authentication');

  await check('QA-01 duplicate email is rejected', async () => {
    const { status } = await api('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Clash',
        email: `host.${stamp}@example.com`,
        password: 'correct-horse-battery',
      }),
    });
    assert.equal(status, 409);
  });

  await check('QA-02 wrong password is rejected', async () => {
    const { status } = await api('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: `host.${stamp}@example.com`, password: 'wrong-password' }),
    });
    assert.equal(status, 401);
  });

  await check('QA-03 unknown email and wrong password look identical', async () => {
    const unknown = await api<{ error: { message: string } }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: `nobody.${stamp}@example.com`, password: 'whatever' }),
    });
    const wrong = await api<{ error: { message: string } }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: `host.${stamp}@example.com`, password: 'whatever' }),
    });
    assert.equal(unknown.status, wrong.status);
    assert.equal(unknown.body.error.message, wrong.body.error.message);
  });

  await check('QA-04 protected route rejects a missing token', async () => {
    const { status } = await api('/api/v1/auth/me');
    assert.equal(status, 401);
  });

  await check('QA-05 protected route rejects a forged token', async () => {
    const { status } = await api('/api/v1/auth/me', { token: 'not.a.real.token' });
    assert.equal(status, 401);
  });

  await check('QA-06 refresh rotates and old token is dead', async () => {
    const victim = await makeUser('rotate');
    const first = await api<{ tokens: { refreshToken: string } }>('/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: victim.tokens.refreshToken }),
    });
    assert.equal(first.status, 200);
    assert.notEqual(first.body.tokens.refreshToken, victim.tokens.refreshToken);

    const replay = await api('/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: victim.tokens.refreshToken }),
    });
    assert.equal(replay.status, 401);
  });

  await check('QA-07 refresh replay revokes every session for that user', async () => {
    const victim = await makeUser('replay');
    const rotated = await api<{ tokens: { refreshToken: string } }>('/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: victim.tokens.refreshToken }),
    });
    // Replaying the consumed token is treated as theft.
    await api('/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: victim.tokens.refreshToken }),
    });
    // ...so the token handed out in between must be dead too.
    const after = await api('/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: rotated.body.tokens.refreshToken }),
    });
    assert.equal(after.status, 401);
  });

  await check('QA-08 socket refuses a connection with no token', async () => {
    await assert.rejects(() => connect(''), /timed out|UNAUTHORIZED|xhr|websocket/i);
  });

  await check('QA-09 socket refuses a forged token', async () => {
    await assert.rejects(() => connect('nonsense.token.value'), /UNAUTHORIZED|Error/i);
  });

  // --------------------------------------------------------------- ROOMS ---
  section('Rooms');

  const hostSocket = await connect(host.tokens.accessToken);
  const guestSocket = await connect(guest.tokens.accessToken);
  const strangerSocket = await connect(stranger.tokens.accessToken);

  const created = await api<{ room: { id: string; code: string } }>('/api/v1/rooms', {
    method: 'POST',
    token: host.tokens.accessToken,
    body: JSON.stringify({ name: 'QA room', isPrivate: true, maxUsers: 2 }),
  });
  const room = created.body.room;

  await check('QA-10 room code is six unambiguous characters', () => {
    assert.match(room.code, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
  });

  await check('QA-11 joining a nonexistent code fails', async () => {
    await assert.rejects(() => request(guestSocket, 'room:join', { code: 'ZZZZZZ' }), /No room/i);
  });

  await check('QA-12 a malformed code is rejected before lookup', async () => {
    await assert.rejects(() => request(guestSocket, 'room:join', { code: 'abc' }), /six|Validation|code/i);
  });

  await check('QA-13 host joins its own room', async () => {
    const state = await request<{ members: unknown[] }>(hostSocket, 'room:join', {
      code: room.code,
    });
    assert.equal(state.members.length, 1);
  });

  await check('QA-14 guest joins and both are listed', async () => {
    const state = await request<{ members: unknown[] }>(guestSocket, 'room:join', {
      code: room.code,
    });
    assert.equal(state.members.length, 2);
  });

  await check('QA-15 rejoining does not duplicate the member', async () => {
    const state = await request<{ members: unknown[] }>(guestSocket, 'room:join', {
      code: room.code,
    });
    assert.equal(state.members.length, 2);
  });

  await check('QA-16 a full room turns away the next person', async () => {
    await assert.rejects(
      () => request(strangerSocket, 'room:join', { code: room.code }),
      /full/i,
      'maxUsers was 2 and two members are already in',
    );
  });

  await check('QA-17 a non-member cannot read room state', async () => {
    const { status } = await api(`/api/v1/rooms/${room.id}`, {
      token: stranger.tokens.accessToken,
    });
    assert.equal(status, 403);
  });

  await check('QA-18 a non-host cannot end the room', async () => {
    const { status } = await api(`/api/v1/rooms/${room.id}`, {
      method: 'DELETE',
      token: guest.tokens.accessToken,
    });
    assert.equal(status, 403);
  });

  await check('QA-19 a non-host cannot remove anyone', async () => {
    const { status } = await api(`/api/v1/rooms/${room.id}/members/${host.user.id}`, {
      method: 'DELETE',
      token: guest.tokens.accessToken,
    });
    assert.equal(status, 403);
  });

  await check('QA-20 the host cannot be removed from their own room', async () => {
    const { status } = await api(`/api/v1/rooms/${room.id}/members/${host.user.id}`, {
      method: 'DELETE',
      token: host.tokens.accessToken,
    });
    assert.equal(status, 400);
  });

  // ------------------------------------------------------------ PLAYBACK ---
  section('Playback');

  await check('QA-21 playback commands fail with no track loaded', async () => {
    await assert.rejects(
      () => request(hostSocket, 'playback:play', { roomId: room.id }),
      /No track/i,
    );
  });

  await check('QA-22 host loads a track', async () => {
    const result = await request<{ track: { id: string; duration: number | null } }>(
      hostSocket,
      'playback:change-track',
      { roomId: room.id, track: YT, autoplay: true },
    );
    assert.ok(result.track.id);
  });

  const trackId = await request<{ track: { id: string } }>(hostSocket, 'playback:change-track', {
    roomId: room.id,
    track: { ...YT, title: 'QA Track 2' },
    autoplay: true,
  }).then(r => r.track.id);

  await check('QA-23 a non-host cannot pause', async () => {
    await assert.rejects(
      () => request(guestSocket, 'playback:pause', { roomId: room.id, position: 10 }),
      /host/i,
    );
  });

  await check('QA-24 a non-host cannot change the track', async () => {
    await assert.rejects(
      () => request(guestSocket, 'playback:change-track', { roomId: room.id, track: YT }),
      /host/i,
    );
  });

  await check('QA-25 a non-member cannot drive playback', async () => {
    await assert.rejects(
      () => request(strangerSocket, 'playback:play', { roomId: room.id }),
      /host/i,
    );
  });

  await check('QA-26 NaN position is rejected', async () => {
    await assert.rejects(
      () => request(hostSocket, 'playback:seek', { roomId: room.id, position: 'abc' }),
      /Expected number|Validation|number/i,
    );
  });

  await check('QA-27 negative position is rejected', async () => {
    await assert.rejects(
      () => request(hostSocket, 'playback:seek', { roomId: room.id, position: -10 }),
      /greater than or equal|Validation|number/i,
    );
  });

  await check('QA-28 duration reported after load is stored', async () => {
    const state = await request<{ position: number } | null>(hostSocket, 'playback:report-duration', {
      roomId: room.id,
      trackId,
      duration: 212,
    });
    assert.ok(state, 'expected the report to be accepted for the current track');

    const { body } = await api<{ track: { duration: number | null } }>(
      `/api/v1/rooms/${room.id}/track`,
      { token: host.tokens.accessToken },
    );
    assert.equal(body.track.duration, 212);
  });

  await check('QA-29 a duration report for an old track is ignored', async () => {
    const stale = await request<unknown>(hostSocket, 'playback:report-duration', {
      roomId: room.id,
      trackId: '00000000-0000-4000-8000-000000000000',
      duration: 999,
    });
    assert.equal(stale, null);

    const { body } = await api<{ track: { duration: number | null } }>(
      `/api/v1/rooms/${room.id}/track`,
      { token: host.tokens.accessToken },
    );
    assert.equal(body.track.duration, 212, 'the live track duration must not change');
  });

  await check('QA-30 seek past the end clamps to the duration', async () => {
    const state = await request<{ position: number }>(hostSocket, 'playback:seek', {
      roomId: room.id,
      position: 9_999,
    });
    assert.equal(state.position, 212);
  });

  await check('QA-31 pause holds position, play advances it', async () => {
    await request(hostSocket, 'playback:seek', { roomId: room.id, position: 30 });
    const paused = await request<{ position: number; isPlaying: boolean }>(
      hostSocket,
      'playback:pause',
      { roomId: room.id, position: 30 },
    );
    assert.equal(paused.isPlaying, false);

    await sleep(1_200);
    const stillThere = await request<{ playback: { position: number } }>(
      guestSocket,
      'room:sync-request',
      { roomId: room.id },
    );
    assert.ok(
      Math.abs(stillThere.playback.position - 30) < 0.2,
      `paused position drifted to ${stillThere.playback.position}`,
    );

    await request(hostSocket, 'playback:play', { roomId: room.id, position: 30 });
    await sleep(1_200);
    const moved = await request<{ playback: { position: number } }>(
      guestSocket,
      'room:sync-request',
      { roomId: room.id },
    );
    assert.ok(moved.playback.position > 30.8, `expected advance, got ${moved.playback.position}`);
  });

  await check('QA-32 host commands reach the other client', async () => {
    const seen = maybe<{ position: number }>(guestSocket, 'playback:seek', 3_000);
    await request(hostSocket, 'playback:seek', { roomId: room.id, position: 77 });
    const payload = await seen;
    assert.ok(payload, 'guest never received playback:seek');
    assert.equal(payload.position, 77);
  });

  // ------------------------------------------------------- MEMBERSHIP ------
  section('Membership changes');

  await check('QA-33 a removed member stops receiving playback (regression)', async () => {
    const { status } = await api(`/api/v1/rooms/${room.id}/members/${guest.user.id}`, {
      method: 'DELETE',
      token: host.tokens.accessToken,
    });
    assert.equal(status, 204);

    await sleep(300);
    const leaked = maybe<unknown>(guestSocket, 'playback:seek', 1_500);
    await request(hostSocket, 'playback:seek', { roomId: room.id, position: 55 });

    assert.equal(await leaked, null, 'a removed member was still receiving room broadcasts');
  });

  await check('QA-34 a removed member cannot read the room', async () => {
    const { status } = await api(`/api/v1/rooms/${room.id}`, { token: guest.tokens.accessToken });
    assert.equal(status, 403);
  });

  await check('QA-35 host transfer moves control', async () => {
    await request(strangerSocket, 'room:join', { code: room.code });

    const { status } = await api(`/api/v1/rooms/${room.id}/transfer-host`, {
      method: 'POST',
      token: host.tokens.accessToken,
      body: JSON.stringify({ userId: stranger.user.id }),
    });
    assert.equal(status, 200);

    // The old host must lose the transport...
    await assert.rejects(
      () => request(hostSocket, 'playback:pause', { roomId: room.id, position: 5 }),
      /host/i,
    );
    // ...and the new host must gain it.
    await request(strangerSocket, 'playback:pause', { roomId: room.id, position: 5 });
  });

  // ------------------------------------------------------------ LIFECYCLE --
  section('Room lifecycle');

  await check('QA-36 ending the room notifies members', async () => {
    const ended = maybe<{ roomId: string }>(hostSocket, 'room:ended', 3_000);
    const { status } = await api(`/api/v1/rooms/${room.id}`, {
      method: 'DELETE',
      token: stranger.tokens.accessToken,
    });
    assert.equal(status, 200);
    assert.ok(await ended, 'no room:ended broadcast');
  });

  await check('QA-37 an ended room cannot be rejoined', async () => {
    await assert.rejects(
      () => request(strangerSocket, 'room:join', { code: room.code }),
      /ended/i,
    );
  });

  await check('QA-38 an ended room serves no state on resync (regression)', async () => {
    await assert.rejects(
      () => request(strangerSocket, 'room:sync-request', { roomId: room.id }),
      /ended/i,
      'an ended room handed back live playback state',
    );
  });

  // ------------------------------------------------------- RATE LIMITING ---
  section('Abuse resistance');

  await check('QA-39 credential endpoint throttles a burst', async () => {
    const attempts = await Promise.all(
      Array.from({ length: 25 }, () =>
        api('/api/v1/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: `flood.${stamp}@example.com`, password: 'guessing' }),
        }).then(r => r.status),
      ),
    );
    assert.ok(
      attempts.includes(429),
      `25 rapid login attempts drew no 429: ${[...new Set(attempts)].join(',')}`,
    );
  });

  await check('QA-40 playback events are throttled per socket', async () => {
    const solo = await makeUser('flood');
    const soloSocket = await connect(solo.tokens.accessToken);
    const own = await api<{ room: { id: string; code: string } }>('/api/v1/rooms', {
      method: 'POST',
      token: solo.tokens.accessToken,
      body: JSON.stringify({ name: 'Flood', isPrivate: true, maxUsers: 5 }),
    });
    await request(soloSocket, 'room:join', { code: own.body.room.code });
    await request(soloSocket, 'playback:change-track', {
      roomId: own.body.room.id,
      track: { ...YT, externalId: `qa-flood-${stamp}` },
      autoplay: false,
    });

    let throttled = false;
    for (let i = 0; i < 200; i += 1) {
      try {
        await request(soloSocket, 'playback:seek', { roomId: own.body.room.id, position: i % 50 });
      } catch (err) {
        if (/Too many/i.test(String(err))) {
          throttled = true;
          break;
        }
        throw err;
      }
    }
    soloSocket.disconnect();
    assert.ok(throttled, '200 rapid seeks were all accepted');
  });

  // ---------------------------------------------------- HOST DISCONNECT ---
  // These wait out the real 20s grace period, so they are the slow ones.
  section('Host disconnect (PRD §29)');

  async function freshRoom(): Promise<{
    roomId: string;
    code: string;
    owner: Auth;
    ownerSocket: Socket;
    other: Auth;
    otherSocket: Socket;
  }> {
    const owner = await makeUser(`owner${Math.floor(Math.random() * 1e6)}`);
    const other = await makeUser(`other${Math.floor(Math.random() * 1e6)}`);
    const ownerSocket = await connect(owner.tokens.accessToken);
    const otherSocket = await connect(other.tokens.accessToken);

    const { body } = await api<{ room: { id: string; code: string } }>('/api/v1/rooms', {
      method: 'POST',
      token: owner.tokens.accessToken,
      body: JSON.stringify({ name: 'Handover', isPrivate: true, maxUsers: 5 }),
    });

    await request(ownerSocket, 'room:join', { code: body.room.code });
    await request(otherSocket, 'room:join', { code: body.room.code });

    return {
      roomId: body.room.id,
      code: body.room.code,
      owner,
      ownerSocket,
      other,
      otherSocket,
    };
  }

  await check('QA-41 a host who stays gone hands the room over', async () => {
    const ctx = await freshRoom();

    const changed = maybe<{ hostUserId: string }>(ctx.otherSocket, 'room:host-changed', 30_000);
    ctx.ownerSocket.disconnect();

    const payload = await changed;
    assert.ok(payload, 'no room:host-changed within the grace period + margin');
    assert.equal(payload.hostUserId, ctx.other.user.id);

    // The promoted member must actually be able to drive playback now.
    await request(ctx.otherSocket, 'playback:change-track', {
      roomId: ctx.roomId,
      track: { ...YT, externalId: `qa-handover-${Date.now()}` },
      autoplay: false,
    });

    ctx.otherSocket.disconnect();
  });

  await check('QA-42 a host who reconnects in time keeps the room', async () => {
    const ctx = await freshRoom();

    ctx.ownerSocket.disconnect();
    await sleep(3_000);

    // Back well inside the grace window.
    const reborn = await connect(ctx.owner.tokens.accessToken);
    await request(reborn, 'room:join', { code: ctx.code });

    const changed = maybe<{ hostUserId: string }>(ctx.otherSocket, 'room:host-changed', 25_000);
    assert.equal(await changed, null, 'host was handed over despite reconnecting in time');

    // Still the host.
    await request(reborn, 'playback:change-track', {
      roomId: ctx.roomId,
      track: { ...YT, externalId: `qa-keep-${Date.now()}` },
      autoplay: false,
    });

    reborn.disconnect();
    ctx.otherSocket.disconnect();
  });

  hostSocket.disconnect();
  guestSocket.disconnect();
  strangerSocket.disconnect();

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failures.length) console.log(`failed: ${failures.join(', ')}`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(err => {
  console.error('\nHarness crashed:', err);
  process.exit(1);
});
