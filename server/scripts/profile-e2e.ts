/**
 * Friend requests, avatars and profiles, driven against a running server.
 * Not part of `npm test`: it needs the server, PostgreSQL and Redis to be up.
 *
 *   npm run dev              # in one terminal
 *   npm run test:profile     # in another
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
      ...(rest.body instanceof FormData ? {} : { 'content-type': 'application/json' }),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(rest.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new Error(`${init.method ?? 'GET'} ${path} -> ${res.status} ${await res.text()}`);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

/** Returns true when the call was rejected, which is what several checks want. */
async function rejects(fn: () => Promise<unknown>): Promise<boolean> {
  try {
    await fn();
    return false;
  } catch {
    return true;
  }
}

interface AuthResponse {
  user: { id: string; name: string };
  tokens: { accessToken: string };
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

function collect<T>(socket: Socket, event: string): T[] {
  const seen: T[] = [];
  socket.on(event, (payload: T) => seen.push(payload));
  return seen;
}

/** Smallest valid PNG — enough to prove the upload path works end to end. */
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

interface Profile {
  id: string;
  name: string;
  bio: string | null;
  avatarUrl: string | null;
  friends: number;
  friendState: string;
  isSelf: boolean;
  pendingFriendRequests?: number;
}

async function main(): Promise<void> {
  console.log(`\nprofile e2e against ${BASE}\n`);

  const alice = await registerUser(`Alice${stamp}`);
  const bob = await registerUser(`Bob${stamp}`);
  const carol = await registerUser(`Carol${stamp}`);

  const aliceSocket = await connect(alice.tokens.accessToken);
  const bobSocket = await connect(bob.tokens.accessToken);

  // ---- profile ------------------------------------------------------------
  console.log('profile');

  const updated = await api<{ user: Profile }>('/api/v1/users/me', {
    method: 'PATCH',
    token: alice.tokens.accessToken,
    body: JSON.stringify({ bio: 'Night shift listener' }),
  });
  check('a bio can be set', () => assert.equal(updated.user.bio, 'Night shift listener'));

  const emptyPatch = await rejects(() =>
    api('/api/v1/users/me', {
      method: 'PATCH',
      token: alice.tokens.accessToken,
      body: JSON.stringify({}),
    }),
  );
  check('an empty update is rejected rather than reported as saved', () =>
    assert.ok(emptyPatch),
  );

  const longBio = await rejects(() =>
    api('/api/v1/users/me', {
      method: 'PATCH',
      token: alice.tokens.accessToken,
      body: JSON.stringify({ bio: 'x'.repeat(201) }),
    }),
  );
  check('an over-long bio is rejected', () => assert.ok(longBio));

  const self = await api<{ user: Profile }>('/api/v1/users/me', {
    token: alice.tokens.accessToken,
  });
  check('me knows it is me', () => assert.equal(self.user.isSelf, true));

  const search = await api<{ users: { id: string; friendState: string }[] }>(
    `/api/v1/users/search?q=Bob${stamp}`,
    { token: alice.tokens.accessToken },
  );
  check('search finds someone by name', () =>
    assert.ok(search.users.some(u => u.id === bob.user.id)),
  );
  check('search never returns the searcher', () =>
    assert.equal(search.users.some(u => u.id === alice.user.id), false),
  );

  // ---- avatar -------------------------------------------------------------
  console.log('\navatar');

  const form = new FormData();
  form.append('avatar', new Blob([PNG_1PX], { type: 'image/png' }), 'me.png');

  const uploaded = await api<{ user: Profile }>('/api/v1/users/me/avatar', {
    method: 'POST',
    token: alice.tokens.accessToken,
    body: form,
  });

  check('the avatar url is returned', () =>
    assert.match(uploaded.user.avatarUrl ?? '', /^\/uploads\/avatars\/[\w-]+\.png$/),
  );
  check('the filename is not the one that was uploaded', () =>
    assert.equal((uploaded.user.avatarUrl ?? '').includes('me.png'), false),
  );

  const image = await fetch(`${BASE}${uploaded.user.avatarUrl}`);
  check('the avatar is served back', () => assert.equal(image.status, 200));
  check('it is served as an image', () =>
    assert.match(image.headers.get('content-type') ?? '', /image\/png/),
  );
  check('the browser is told not to sniff it', () =>
    assert.equal(image.headers.get('x-content-type-options'), 'nosniff'),
  );

  // Replacing should leave only the new file reachable.
  const first = uploaded.user.avatarUrl as string;
  const form2 = new FormData();
  form2.append('avatar', new Blob([PNG_1PX], { type: 'image/png' }), 'other.png');
  const replaced = await api<{ user: Profile }>('/api/v1/users/me/avatar', {
    method: 'POST',
    token: alice.tokens.accessToken,
    body: form2,
  });
  await sleep(200);

  check('replacing gives a different url', () =>
    assert.notEqual(replaced.user.avatarUrl, first),
  );
  const oldImage = await fetch(`${BASE}${first}`);
  check('the replaced file is deleted from disk', () => assert.equal(oldImage.status, 404));

  const badType = new FormData();
  badType.append('avatar', new Blob([Buffer.from('#!/bin/sh\n')], { type: 'text/plain' }), 'x.sh');
  const rejectedType = await rejects(() =>
    api('/api/v1/users/me/avatar', {
      method: 'POST',
      token: alice.tokens.accessToken,
      body: badType,
    }),
  );
  check('a non-image is refused', () => assert.ok(rejectedType));

  const tooBig = new FormData();
  tooBig.append('avatar', new Blob([Buffer.alloc(6 * 1024 * 1024)], { type: 'image/png' }), 'big.png');
  const rejectedSize = await rejects(() =>
    api('/api/v1/users/me/avatar', {
      method: 'POST',
      token: alice.tokens.accessToken,
      body: tooBig,
    }),
  );
  check('an oversized image is refused', () => assert.ok(rejectedSize));

  const removed = await api<{ user: Profile }>('/api/v1/users/me/avatar', {
    method: 'DELETE',
    token: alice.tokens.accessToken,
  });
  check('the avatar can be removed', () => assert.equal(removed.user.avatarUrl, null));

  // ---- friend requests ----------------------------------------------------
  console.log('\nfriend requests');

  const bobInbox = collect<{ id: string; fromUserId: string }>(bobSocket, 'friend:request');
  const aliceAccepted = collect<{ id: string }>(aliceSocket, 'friend:accepted');

  const sent = await api<{ request: { id: string; status: string }; autoAccepted: boolean }>(
    `/api/v1/users/${bob.user.id}/friend-request`,
    {
      method: 'POST',
      token: alice.tokens.accessToken,
      body: JSON.stringify({ message: 'from the room last night' }),
    },
  );
  await sleep(300);

  check('the request starts pending', () => assert.equal(sent.request.status, 'pending'));
  check('the recipient is notified live', () =>
    assert.ok(bobInbox.some(r => r.id === sent.request.id)),
  );

  const selfAdd = await rejects(() =>
    api(`/api/v1/users/${alice.user.id}/friend-request`, {
      method: 'POST',
      token: alice.tokens.accessToken,
      body: JSON.stringify({}),
    }),
  );
  check('nobody can add themselves', () => assert.ok(selfAdd));

  const again = await api<{ request: { id: string } }>(
    `/api/v1/users/${bob.user.id}/friend-request`,
    { method: 'POST', token: alice.tokens.accessToken, body: JSON.stringify({}) },
  );
  check('asking twice reuses the same request', () =>
    assert.equal(again.request.id, sent.request.id),
  );

  const bobView = await api<{ user: Profile }>(`/api/v1/users/${alice.user.id}`, {
    token: bob.tokens.accessToken,
  });
  check('the recipient sees it as incoming', () =>
    assert.equal(bobView.user.friendState, 'incoming'),
  );

  const aliceView = await api<{ user: Profile }>(`/api/v1/users/${bob.user.id}`, {
    token: alice.tokens.accessToken,
  });
  check('the sender sees it as outgoing', () =>
    assert.equal(aliceView.user.friendState, 'outgoing'),
  );

  const wrongHands = await rejects(() =>
    api(`/api/v1/friend-requests/${sent.request.id}/accept`, {
      method: 'POST',
      token: carol.tokens.accessToken,
    }),
  );
  check('a third party cannot accept it', () => assert.ok(wrongHands));

  const count = await api<{ pending: number }>('/api/v1/users/me/friend-requests/count', {
    token: bob.tokens.accessToken,
  });
  check('the pending count drives a badge', () => assert.equal(count.pending, 1));

  await api(`/api/v1/friend-requests/${sent.request.id}/accept`, {
    method: 'POST',
    token: bob.tokens.accessToken,
  });
  await sleep(300);

  check('the sender is told it was accepted', () =>
    assert.ok(aliceAccepted.some(r => r.id === sent.request.id)),
  );

  const bothFriends = await api<{ user: Profile }>(`/api/v1/users/${bob.user.id}`, {
    token: alice.tokens.accessToken,
  });
  check('both sides are now friends', () => {
    assert.equal(bothFriends.user.friendState, 'friends');
    assert.equal(bothFriends.user.friends, 1);
  });

  const friends = await api<{ friends: { id: string }[] }>('/api/v1/users/me/friends', {
    token: bob.tokens.accessToken,
  });
  check('the friend list reads the same from the other side', () =>
    assert.ok(friends.friends.some(f => f.id === alice.user.id)),
  );

  const twice = await rejects(() =>
    api(`/api/v1/friend-requests/${sent.request.id}/accept`, {
      method: 'POST',
      token: bob.tokens.accessToken,
    }),
  );
  check('a request cannot be accepted twice', () => assert.ok(twice));

  const alreadyFriends = await rejects(() =>
    api(`/api/v1/users/${bob.user.id}/friend-request`, {
      method: 'POST',
      token: alice.tokens.accessToken,
      body: JSON.stringify({}),
    }),
  );
  check('friends cannot re-add each other', () => assert.ok(alreadyFriends));

  // Crossed requests: both press Add, nobody presses Accept.
  await api(`/api/v1/users/${alice.user.id}/friend-request`, {
    method: 'POST',
    token: carol.tokens.accessToken,
    body: JSON.stringify({}),
  });
  const crossed = await api<{ autoAccepted: boolean }>(
    `/api/v1/users/${carol.user.id}/friend-request`,
    { method: 'POST', token: alice.tokens.accessToken, body: JSON.stringify({}) },
  );
  check('two people who both asked end up friends', () =>
    assert.equal(crossed.autoAccepted, true),
  );

  // Decline, then re-ask.
  const dave = await registerUser(`Dave${stamp}`);
  const toDave = await api<{ request: { id: string } }>(
    `/api/v1/users/${dave.user.id}/friend-request`,
    { method: 'POST', token: bob.tokens.accessToken, body: JSON.stringify({}) },
  );
  await api(`/api/v1/friend-requests/${toDave.request.id}/decline`, {
    method: 'POST',
    token: dave.tokens.accessToken,
  });

  const afterDecline = await api<{ user: Profile }>(`/api/v1/users/${dave.user.id}`, {
    token: bob.tokens.accessToken,
  });
  check('a declined request leaves no pending state', () =>
    assert.equal(afterDecline.user.friendState, 'none'),
  );

  const reAsked = await api<{ request: { id: string; status: string } }>(
    `/api/v1/users/${dave.user.id}/friend-request`,
    { method: 'POST', token: bob.tokens.accessToken, body: JSON.stringify({}) },
  );
  check('asking again after a decline reopens the same row', () => {
    assert.equal(reAsked.request.id, toDave.request.id);
    assert.equal(reAsked.request.status, 'pending');
  });

  await api(`/api/v1/friend-requests/${reAsked.request.id}`, {
    method: 'DELETE',
    token: bob.tokens.accessToken,
  });
  const afterCancel = await api<{ user: Profile }>(`/api/v1/users/${dave.user.id}`, {
    token: bob.tokens.accessToken,
  });
  check('cancelling withdraws it', () => assert.equal(afterCancel.user.friendState, 'none'));

  await api(`/api/v1/users/${bob.user.id}/friend`, {
    method: 'DELETE',
    token: alice.tokens.accessToken,
  });
  // Bob's profile, seen by Alice: his count, not hers.
  const afterUnfriend = await api<{ user: Profile }>(`/api/v1/users/${bob.user.id}`, {
    token: alice.tokens.accessToken,
  });
  check('unfriending returns the pair to a clean slate', () => {
    assert.equal(afterUnfriend.user.friendState, 'none');
    assert.equal(afterUnfriend.user.friends, 0);
  });

  const aliceAfter = await api<{ user: Profile }>('/api/v1/users/me', {
    token: alice.tokens.accessToken,
  });
  check('unfriending one person leaves the others alone', () =>
    assert.equal(aliceAfter.user.friends, 1),
  );

  const reAddable = await api<{ request: { status: string } }>(
    `/api/v1/users/${bob.user.id}/friend-request`,
    { method: 'POST', token: alice.tokens.accessToken, body: JSON.stringify({}) },
  );
  check('an unfriended pair can start over', () =>
    assert.equal(reAddable.request.status, 'pending'),
  );

  aliceSocket.disconnect();
  bobSocket.disconnect();

  console.log(`\n${passed} passed, ${failed} failed\n`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
