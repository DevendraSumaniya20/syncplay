# SyncPlay Server

Node.js + TypeScript backend for synchronized listening. The server is a **clock + state coordinator** — it broadcasts playback state (`trackId`, `position`, `isPlaying`, `serverTimestamp`). It never captures, stores, or relays audio.

## Stack

Express · Socket.IO · Prisma · PostgreSQL · Redis · JWT (access + rotating refresh)

## Setup

```bash
# 1. Infra (from repo root)
docker compose up -d

# 2. Env — .env is already generated with random secrets.
#    Regenerate any time with: openssl rand -hex 64
cp .env.example .env   # only if .env is missing

# 3. Install + schema
npm install
npm run prisma:migrate -- --name init

# 4. Run
npm run dev
```

Server listens on `http://localhost:4000`. Health check: `GET /health`.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Watch mode via tsx |
| `npm run build` / `npm start` | Compile to `dist/` and run |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Clock-math and room-code tests (no infra required) |
| `npm run test:e2e` | Two-client sync test against a running server |
| `npm run prisma:migrate` | Create + apply a migration |
| `npm run prisma:studio` | Browse the database |

## API (v1)

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| POST | `/api/v1/auth/register` | — | Rate limited: 10/min per IP |
| POST | `/api/v1/auth/login` | — | Rate limited: 10/min per IP |
| POST | `/api/v1/auth/refresh` | — | Rotates the refresh token |
| POST | `/api/v1/auth/logout` | — | Invalidates one refresh token |
| GET | `/api/v1/auth/me` | Bearer | Profile |
| PATCH | `/api/v1/auth/me` | Bearer | Update `name` / `avatarUrl` |
| DELETE | `/api/v1/auth/me` | Bearer | Delete account, revoke all sessions |
| POST | `/api/v1/rooms` | Bearer | Create room, returns `code` |
| POST | `/api/v1/rooms/join` | Bearer | Join by code |
| GET | `/api/v1/rooms/:roomId` | Bearer | Room + members + `serverTime` |
| DELETE | `/api/v1/rooms/:roomId` | Host | End room |
| GET | `/api/v1/rooms/:roomId/members` | Bearer | Members with online flags |
| DELETE | `/api/v1/rooms/:roomId/members/:userId` | Host | Remove a member |
| POST | `/api/v1/rooms/:roomId/transfer-host` | Host | Hand over control |
| GET | `/api/v1/rooms/:roomId/track` | Bearer | Current track + projected playback |
| POST | `/api/v1/rooms/:roomId/track` | Host | Set track (metadata + id only) |

## Socket.IO

Authenticate during the handshake — the connection is rejected without a valid access token:

```ts
io('http://localhost:4000', { auth: { token: accessToken } });
```

`userId`, `roomId`, and `role` sent by a client are never trusted; identity comes from the verified token.

### Events

The full typed contract is `src/sockets/socket.events.ts` — mirror that file in the app.

| Client → server | Host only | Purpose |
| --- | --- | --- |
| `room:join` | — | Join by code; acks the full room state |
| `room:leave` | — | Leave the room |
| `room:sync-request` | — | Re-fetch state after a reconnect |
| `room:heartbeat` | — | Keeps `lastSeenAt` fresh |
| `time:ping` | — | Clock probe; acks `{ clientSentAt, serverTime }` |
| `playback:play` | yes | Start at an optional reported position |
| `playback:pause` | yes | Pause at a reported position |
| `playback:seek` | yes | Jump to a position |
| `playback:change-track` | yes | Switch track by `{ source, externalId, … }` |

| Server → client | Purpose |
| --- | --- |
| `room:state` | Full snapshot: room, members, projected playback, `serverTime` |
| `room:user-joined` / `room:user-left` | Membership changed |
| `room:user-online` / `room:user-offline` | Presence changed (same member, different connection) |
| `room:host-changed` | New `hostUserId` |
| `room:ended` | Room closed by the host |
| `room:error` | Error for a request that carried no ack |
| `playback:play` / `playback:pause` / `playback:seek` | State change, each with a fresh `serverTimestamp` |
| `playback:track-changed` | New track + reset playback |
| `room:sync` | Drift beacon, every 10s while playing |

Every handler re-checks host ownership in the database. `userId`, `roomId`, and `role` from a client are never trusted.

## Sync model

The server stores one clock reading per room: at `serverTimestamp` the track was at `position` and `isPlaying`. Positions are **projected to now** before every send, so a joiner mid-track starts where the room actually is.

Client side:

```ts
// 1. Measure clock offset once per connection, then occasionally.
//    NTP-style: assume the request and response legs are symmetric.
const t0 = Date.now();
const { serverTime } = await ping(t0);        // ack from time:ping
const t1 = Date.now();
const rtt = t1 - t0;
const offset = serverTime + rtt / 2 - t1;     // add to local clock to get server time

// 2. Derive the expected position from any playback payload.
const serverNow = Date.now() + offset;
const expected = state.isPlaying
  ? state.position + (serverNow - state.serverTimestamp) / 1000
  : state.position;

// 3. Correct on the room:sync beacon (PRD §10).
const drift = expected - player.currentTime;
if (Math.abs(drift) > 1)        player.seekTo(expected);   // hard seek
else if (Math.abs(drift) > 0.3) player.setRate(drift > 0 ? 1.02 : 0.98); // ease back
else                            player.setRate(1);
```

Step 1 is the part PRD §9 leaves out. Its formula assumes the device clock matches the server's; phone clocks drift by seconds, and skipping the offset makes every joiner start wrong by exactly that drift.

## Token model

- **Access token** — short-lived (15m), stateless JWT, sent as `Authorization: Bearer`.
- **Refresh token** — 30d JWT whose `jti` is tracked in Redis. Redis is the authority on validity, so logout and revocation take effect immediately.
- **Rotation** — every refresh consumes the presented token. A valid signature with an unknown `jti` means replay: every session for that user is revoked.

## Redis keys

```
auth:refresh:{jti}            -> userId
auth:user:{userId}:refresh    -> set of live jtis
room:{roomId}:state           -> playback state       (phase 3)
room:{roomId}:users           -> presence             (phase 2)
rl:{scope}:{identifier}       -> rate limit counter
```
