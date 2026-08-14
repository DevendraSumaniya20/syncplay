/**
 * Chat, follows and track requests, driven against a running server with two
 * real clients. Not part of `npm test`: it needs the server, PostgreSQL and
 * Redis to be up.
 *
 *   npm run dev              # in one terminal
 *   npm run test:social      # in another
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

function emit<T>(socket: Socket, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${event} timed out`)), 5_000);
    socket.emit(event, payload, (response: { ok: boolean; data?: T; error?: { message: string } }) => {
      clearTimeout(timer);
      if (response?.ok) resolve(response.data as T);
      else reject(new Error(response?.error?.message ?? `${event} failed`));
    });
  });
}

/** Collects every occurrence of an event so assertions can look back over them. */
function collect<T>(socket: Socket, event: string): T[] {
  const seen: T[] = [];
  socket.on(event, (payload: T) => seen.push(payload));
  return seen;
}

async function main(): Promise<void> {
  console.log(`\nsocial e2e against ${BASE}\n`);

  const host = await registerUser(`Host${stamp}`);
  const guest = await registerUser(`Guest${stamp}`);

  const hostSocket = await connect(host.tokens.accessToken);
  const guestSocket = await connect(guest.tokens.accessToken);

  // A public room, so the follow feed has something to find.
  const { room } = await api<{ room: { id: string; code: string } }>('/api/v1/rooms', {
    method: 'POST',
    token: host.tokens.accessToken,
    body: JSON.stringify({ name: 'Social room', isPrivate: false, maxUsers: 10 }),
  });

  await emit(hostSocket, 'room:join', { code: room.code });
  await emit(guestSocket, 'room:join', { code: room.code });

  // ---- chat ---------------------------------------------------------------
  console.log('chat');

  const hostSaw = collect<{ id: string; body: string; userId: string; atPosition: number | null }>(
    hostSocket,
    'chat:message',
  );
  const guestSaw = collect<{ id: string; body: string }>(guestSocket, 'chat:message');

  const sent = await emit<{ id: string; body: string; atPosition: number | null }>(
    guestSocket,
    'chat:send',
    { roomId: room.id, body: 'this bit right here', atPosition: 42.5 },
  );
  await sleep(300);

  check('sender gets the stored message back', () => {
    assert.equal(sent.body, 'this bit right here');
    assert.equal(sent.atPosition, 42.5);
  });
  check('the other client receives it', () => {
    assert.ok(guestSaw.some(m => m.id === sent.id));
    assert.ok(hostSaw.some(m => m.id === sent.id));
  });
  check('the sender receives it too, so an optimistic copy can reconcile', () => {
    assert.equal(guestSaw.filter(m => m.id === sent.id).length, 1);
  });

  await emit(guestSocket, 'chat:send', { roomId: room.id, body: '🔥', kind: 'reaction', atPosition: 43 });
  await sleep(200);

  const history = await api<{ messages: { id: string; kind: string }[]; nextCursor: string | null }>(
    `/api/v1/rooms/${room.id}/messages?limit=10`,
    { token: host.tokens.accessToken },
  );

  check('history returns both messages, newest first', () => {
    assert.equal(history.messages.length, 2);
    assert.equal(history.messages[0]?.kind, 'reaction');
  });
  check('a reaction is stored as a message kind', () => {
    assert.ok(history.messages.some(m => m.kind === 'reaction'));
  });

  await assert.rejects(
    () => emit(guestSocket, 'chat:send', { roomId: room.id, body: '' }),
    /Say something|body/i,
  );
  check('an empty message is rejected', () => undefined);

  await assert.rejects(
    () => emit(guestSocket, 'chat:send', { roomId: room.id, body: 'x'.repeat(501) }),
    /too long|body/i,
  );
  check('an over-long message is rejected', () => undefined);

  // A non-member cannot read the room's chat.
  const stranger = await registerUser(`Stranger${stamp}`);
  let strangerBlocked = false;
  try {
    await api(`/api/v1/rooms/${room.id}/messages`, { token: stranger.tokens.accessToken });
  } catch {
    strangerBlocked = true;
  }
  check('a non-member cannot read the transcript', () => assert.ok(strangerBlocked));

  // ---- track requests -----------------------------------------------------
  console.log('\nrequests');

  const hostRequests = collect<{ id: string; track: { title: string } }>(hostSocket, 'request:new');
  const guestRequests = collect<{ id: string }>(guestSocket, 'request:new');
  const resolved = collect<{ id: string; status: string }>(guestSocket, 'request:resolved');
  const trackChanges = collect<{ track: { title: string } }>(guestSocket, 'playback:track-changed');

  const request = await emit<{ id: string; status: string }>(guestSocket, 'request:create', {
    roomId: room.id,
    track: { source: 'youtube', externalId: 'dQw4w9WgXcQ', title: 'Requested track' },
  });
  await sleep(300);

  check('the request starts pending', () => assert.equal(request.status, 'pending'));
  check('only the host is told about it', () => {
    assert.equal(hostRequests.length, 1);
    assert.equal(guestRequests.length, 0);
  });

  await assert.rejects(
    () => emit(guestSocket, 'request:resolve', { roomId: room.id, requestId: request.id, accept: true }),
    /host/i,
  );
  check('a member cannot answer their own request', () => undefined);

  await emit(hostSocket, 'request:resolve', {
    roomId: room.id,
    requestId: request.id,
    accept: true,
  });
  await sleep(400);

  check('the room hears the outcome', () => {
    assert.ok(resolved.some(r => r.id === request.id && r.status === 'accepted'));
  });
  check('accepting actually changes the track', () => {
    assert.ok(trackChanges.some(t => t.track.title === 'Requested track'));
  });

  await assert.rejects(
    () => emit(hostSocket, 'request:resolve', { roomId: room.id, requestId: request.id, accept: false }),
    /already been answered/i,
  );
  check('a resolved request cannot be answered twice', () => undefined);

  // ---- follows ------------------------------------------------------------
  console.log('\nfollows');

  await api(`/api/v1/users/${host.user.id}/follow`, {
    method: 'POST',
    token: guest.tokens.accessToken,
  });
  // Twice on purpose: following is a state, so arriving at it again is fine.
  await api(`/api/v1/users/${host.user.id}/follow`, {
    method: 'POST',
    token: guest.tokens.accessToken,
  });

  const profile = await api<{ user: { followers: number; isFollowing: boolean } }>(
    `/api/v1/users/${host.user.id}`,
    { token: guest.tokens.accessToken },
  );

  check('following twice counts once', () => assert.equal(profile.user.followers, 1));
  check('the profile knows the viewer follows them', () =>
    assert.equal(profile.user.isFollowing, true),
  );

  let selfFollowBlocked = false;
  try {
    await api(`/api/v1/users/${guest.user.id}/follow`, {
      method: 'POST',
      token: guest.tokens.accessToken,
    });
  } catch {
    selfFollowBlocked = true;
  }
  check('nobody can follow themselves', () => assert.ok(selfFollowBlocked));

  const feed = await api<{ rooms: { code: string }[] }>('/api/v1/feed/live', {
    token: guest.tokens.accessToken,
  });
  check('a public room from someone you follow shows in the live feed', () => {
    assert.ok(feed.rooms.some(r => r.code === room.code));
  });

  // A private room must stay out of the feed.
  const wentLive = collect<{ code: string }>(guestSocket, 'social:host-live');
  const { room: privateRoom } = await api<{ room: { code: string } }>('/api/v1/rooms', {
    method: 'POST',
    token: host.tokens.accessToken,
    body: JSON.stringify({ name: 'Private room', isPrivate: true, maxUsers: 10 }),
  });
  await sleep(400);

  const feedAfter = await api<{ rooms: { code: string }[] }>('/api/v1/feed/live', {
    token: guest.tokens.accessToken,
  });
  check('a private room never appears in the feed', () => {
    assert.equal(feedAfter.rooms.some(r => r.code === privateRoom.code), false);
  });
  check('a private room raises no follower notification', () => {
    assert.equal(wentLive.some(r => r.code === privateRoom.code), false);
  });

  // A public room should notify.
  const { room: publicRoom } = await api<{ room: { code: string } }>('/api/v1/rooms', {
    method: 'POST',
    token: host.tokens.accessToken,
    body: JSON.stringify({ name: 'Announced room', isPrivate: false, maxUsers: 10 }),
  });
  await sleep(500);
  check('a public room reaches followers over their user channel', () => {
    assert.ok(wentLive.some(r => r.code === publicRoom.code));
  });

  await api(`/api/v1/users/${host.user.id}/follow`, {
    method: 'DELETE',
    token: guest.tokens.accessToken,
  });
  const after = await api<{ user: { followers: number; isFollowing: boolean } }>(
    `/api/v1/users/${host.user.id}`,
    { token: guest.tokens.accessToken },
  );
  check('unfollowing sticks', () => {
    assert.equal(after.user.isFollowing, false);
    assert.equal(after.user.followers, 0);
  });

  hostSocket.disconnect();
  guestSocket.disconnect();

  console.log(`\n${passed} passed, ${failed} failed\n`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
