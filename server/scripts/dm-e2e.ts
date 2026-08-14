/**
 * Direct messages between friends, driven against a running server with two
 * real clients. Not part of `npm test`: it needs the server, PostgreSQL and
 * Redis to be up.
 *
 *   npm run dev          # in one terminal
 *   npm run test:dm      # in another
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

function emit<T>(socket: Socket, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${event} timed out`)), 5_000);
    socket.emit(event, payload, (res: { ok: boolean; data?: T; error?: { message: string } }) => {
      clearTimeout(timer);
      if (res?.ok) resolve(res.data as T);
      else reject(new Error(res?.error?.message ?? `${event} failed`));
    });
  });
}

function collect<T>(socket: Socket, event: string): T[] {
  const seen: T[] = [];
  socket.on(event, (payload: T) => seen.push(payload));
  return seen;
}

async function rejects(fn: () => Promise<unknown>): Promise<boolean> {
  try {
    await fn();
    return false;
  } catch {
    return true;
  }
}

async function befriend(a: AuthResponse, b: AuthResponse): Promise<void> {
  const { request } = await api<{ request: { id: string } }>(
    `/api/v1/users/${b.user.id}/friend-request`,
    { method: 'POST', token: a.tokens.accessToken, body: JSON.stringify({}) },
  );
  await api(`/api/v1/friend-requests/${request.id}/accept`, {
    method: 'POST',
    token: b.tokens.accessToken,
  });
}

interface DM {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  readAt: string | null;
}

async function main(): Promise<void> {
  console.log(`\ndirect messages e2e against ${BASE}\n`);

  const ana = await registerUser(`Ana${stamp}`);
  const ben = await registerUser(`Ben${stamp}`);
  const cy = await registerUser(`Cy${stamp}`);

  const anaSocket = await connect(ana.tokens.accessToken);
  const benSocket = await connect(ben.tokens.accessToken);

  const benGot = collect<DM>(benSocket, 'dm:message');
  const anaGot = collect<DM>(anaSocket, 'dm:message');
  const benTyping = collect<{ userId: string }>(benSocket, 'dm:typing');

  // ---- friendship is the gate ---------------------------------------------
  console.log('access');

  const strangerBlocked = await rejects(() =>
    emit(anaSocket, 'dm:send', { toUserId: ben.user.id, body: 'hello stranger' }),
  );
  check('a non-friend cannot be messaged', () => assert.ok(strangerBlocked));

  const selfBlocked = await rejects(() =>
    emit(anaSocket, 'dm:send', { toUserId: ana.user.id, body: 'note to self' }),
  );
  check('nobody can message themselves', () => assert.ok(selfBlocked));

  await befriend(ana, ben);

  // ---- sending -------------------------------------------------------------
  console.log('\nmessages');

  const first = await emit<DM>(anaSocket, 'dm:send', {
    toUserId: ben.user.id,
    body: 'that drop at 2:31',
  });
  await sleep(300);

  check('the sender gets the stored message back', () =>
    assert.equal(first.body, 'that drop at 2:31'),
  );
  check('the recipient receives it live', () => assert.ok(benGot.some(m => m.id === first.id)));
  check('the sender receives it too, so an optimistic bubble can reconcile', () =>
    assert.ok(anaGot.some(m => m.id === first.id)),
  );
  check('the first message opens the thread', () => assert.ok(first.conversationId));

  const reply = await emit<DM>(benSocket, 'dm:send', {
    toUserId: ana.user.id,
    body: 'played it four times',
  });
  check('a reply lands in the same thread', () =>
    assert.equal(reply.conversationId, first.conversationId),
  );

  const empty = await rejects(() =>
    emit(anaSocket, 'dm:send', { toUserId: ben.user.id, body: '   ' }),
  );
  check('an empty message is rejected', () => assert.ok(empty));

  const tooLong = await rejects(() =>
    emit(anaSocket, 'dm:send', { toUserId: ben.user.id, body: 'x'.repeat(2001) }),
  );
  check('an over-long message is rejected', () => assert.ok(tooLong));

  anaSocket.emit('dm:typing', { toUserId: ben.user.id });
  await sleep(250);
  check('typing reaches the other person', () =>
    assert.ok(benTyping.some(t => t.userId === ana.user.id)),
  );

  // ---- conversations -------------------------------------------------------
  console.log('\nconversations');

  const benList = await api<{ conversations: { id: string; unread: number; lastMessage: { body: string } | null; user: { id: string } }[] }>(
    '/api/v1/conversations',
    { token: ben.tokens.accessToken },
  );
  const thread = benList.conversations.find(c => c.id === first.conversationId);

  check('the thread appears in the list', () => assert.ok(thread));
  check('the list shows the other person, not yourself', () =>
    assert.equal(thread?.user.id, ana.user.id),
  );
  check('the list carries the newest message', () =>
    assert.equal(thread?.lastMessage?.body, 'played it four times'),
  );
  check("only the other person's messages are unread", () => assert.equal(thread?.unread, 1));

  const unread = await api<{ unread: number }>('/api/v1/conversations/unread', {
    token: ben.tokens.accessToken,
  });
  check('the unread count drives a badge', () => assert.equal(unread.unread, 1));

  const history = await api<{ messages: DM[]; nextCursor: string | null }>(
    `/api/v1/conversations/${first.conversationId}/messages?limit=10`,
    { token: ben.tokens.accessToken },
  );
  check('history returns both messages, newest first', () => {
    assert.equal(history.messages.length, 2);
    assert.equal(history.messages[0]?.body, 'played it four times');
  });

  const outsider = await rejects(() =>
    api(`/api/v1/conversations/${first.conversationId}/messages`, {
      token: cy.tokens.accessToken,
    }),
  );
  check('someone outside the thread cannot read it', () => assert.ok(outsider));

  const read = await api<{ read: number }>(
    `/api/v1/conversations/${first.conversationId}/read`,
    { method: 'POST', token: ben.tokens.accessToken },
  );
  check('marking read clears only the other side', () => assert.equal(read.read, 1));

  const afterRead = await api<{ unread: number }>('/api/v1/conversations/unread', {
    token: ben.tokens.accessToken,
  });
  check('the badge goes to zero', () => assert.equal(afterRead.unread, 0));

  // ---- opening a thread before any message --------------------------------
  await befriend(ana, cy);
  const opened = await api<{ conversation: { id: string; user: { id: string } } }>(
    `/api/v1/conversations/with/${cy.user.id}`,
    { token: ana.tokens.accessToken },
  );
  check('a thread can be opened before anything is said', () =>
    assert.equal(opened.conversation.user.id, cy.user.id),
  );

  // The same thread, asked for from the other side.
  const openedAgain = await api<{ conversation: { id: string } }>(
    `/api/v1/conversations/with/${ana.user.id}`,
    { token: cy.tokens.accessToken },
  );
  check('both sides open the same thread', () =>
    assert.equal(openedAgain.conversation.id, opened.conversation.id),
  );

  // ---- unfriending closes the channel --------------------------------------
  console.log('\nafter unfriending');

  await api(`/api/v1/users/${ben.user.id}/friend`, {
    method: 'DELETE',
    token: ana.tokens.accessToken,
  });

  const afterUnfriend = await rejects(() =>
    emit(anaSocket, 'dm:send', { toUserId: ben.user.id, body: 'still there?' }),
  );
  check('unfriending stops new messages', () => assert.ok(afterUnfriend));

  const stillReadable = await api<{ messages: DM[] }>(
    `/api/v1/conversations/${first.conversationId}/messages`,
    { token: ben.tokens.accessToken },
  );
  check('what was already said stays readable', () =>
    assert.equal(stillReadable.messages.length, 2),
  );

  anaSocket.disconnect();
  benSocket.disconnect();

  console.log(`\n${passed} passed, ${failed} failed\n`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
