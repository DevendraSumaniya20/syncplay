# Social features — plan

Chat, follows, and what else is worth building on top of a room. Backend first, then
the app.

---

## What the room is missing

SyncPlay currently has one social act: **the host presses play and everyone hears it.**
Everything else is silent. A member can join, watch a number tick, and leave without ever
being able to say anything — the app gives them no way to react, ask, or be known.

Three gaps, in the order they hurt:

1. **Nobody can speak.** Listening together without being able to say "this bit" is
   listening near someone, not with them.
2. **A member has no agency.** They cannot pick, pause, skip, or suggest. The only
   control they own is *re-align me*.
3. **A room is a dead end.** It ends and the people in it are gone. There is no way to
   find them again.

Chat fixes the first. Track requests fix the second. Follows fix the third.

---

## Scope

| | Feature | Status | Why |
| --- | --- | --- | --- |
| **1** | **Room chat** | You asked for it | The gap that hurts most |
| **2** | **Follow people** | You asked for it | Turns one room into a reason to come back |
| **3** | **Track requests** | My proposal | Members get a voice without the host losing control |
| **4** | **Timestamped reactions** | My proposal | The one social feature only this app can have |
| **5** | Direct messages | Later | Same plumbing as 1 and 2, but a different product |
| **6** | Push notifications | Later | Needs Firebase/APNs setup, not just server work |

I would build **1, 2 and 3** now and **4** next. Reasoning for 3 and 4 below — say the word
if you want them dropped or reordered.

### Why track requests

Right now the transport is host-only for a good reason: playback is a room-level decision,
and letting anyone seek would make the room unlistenable. But that leaves members with
nothing. A **request** threads it: a member proposes a track, the host sees it and accepts
with one tap. The host keeps authority, the member gets a voice, and nothing about the
sync model changes.

### Why timestamped reactions

Every chat app has messages. Only this app knows *what second everyone is on*. A reaction
pinned to `2:31` of the track — not to the wall clock — is something Spotify and WhatsApp
structurally cannot do. Late joiners see it appear when they reach 2:31, so a room that
runs for an hour accumulates a shared annotation of the track itself.

This is the feature that would make the app worth talking about. It is also the cheapest
of the four, because the position is already on every playback message.

---

## Backend

### Data

Three new models, one migration.

```prisma
model Message {
  id        String      @id @default(uuid())
  roomId    String      @map("room_id")
  userId    String      @map("user_id")
  body      String      @db.VarChar(500)
  kind      MessageKind @default(text)
  /** Track position in seconds when sent, if a track was loaded. Null otherwise. */
  atPosition Float?     @map("at_position")
  createdAt DateTime    @default(now()) @map("created_at")

  @@index([roomId, createdAt])
}

model Follow {
  followerId  String   @map("follower_id")
  followingId String   @map("following_id")
  createdAt   DateTime @default(now()) @map("created_at")

  @@id([followerId, followingId])
  @@index([followingId])
}

model TrackRequest {
  id          String        @id @default(uuid())
  roomId      String        @map("room_id")
  userId      String        @map("user_id")
  trackId     String        @map("track_id")
  status      RequestStatus @default(pending)
  createdAt   DateTime      @default(now()) @map("created_at")
  resolvedAt  DateTime?     @map("resolved_at")

  @@index([roomId, status])
}
```

Notes on the shape:

- **`atPosition` on every message.** It costs one nullable float and makes reactions a
  message `kind` rather than a second table. A reaction is a message that happens to be
  one emoji long and anchored to a second.
- **`Follow` has a composite primary key**, no surrogate id. The pair *is* the identity,
  and it makes double-following impossible at the database level rather than in a service
  that might forget to check.
- **Everything cascades from `Room` and `User`.** A deleted room takes its messages with
  it. Chat is scoped to the room's life, not archived beyond it.

### Endpoints

**Chat** — live over the socket, history over REST, because scrollback is a page fetch
and a live message is a push.

| Transport | Event / route | Who |
| --- | --- | --- |
| socket → | `chat:send` `{roomId, body}` | any room member |
| socket ← | `chat:message` `{message}` | everyone in the room |
| socket → | `chat:typing` `{roomId}` | any member, not persisted |
| socket ← | `chat:typing` `{userId}` | everyone else in the room |
| REST | `GET /api/v1/rooms/:roomId/messages?before=&limit=` | any room member |

**Follows** — all REST. Nothing here is real-time.

| Route | Returns |
| --- | --- |
| `POST /api/v1/users/:id/follow` | `{ following: true }` |
| `DELETE /api/v1/users/:id/follow` | `{ following: false }` |
| `GET /api/v1/users/:id` | profile, follower/following counts, `isFollowing` |
| `GET /api/v1/users/me/following` | list |
| `GET /api/v1/users/me/followers` | list |
| `GET /api/v1/feed/live` | people you follow who are hosting a **public** room now |

**Track requests**

| Transport | Event / route | Who |
| --- | --- | --- |
| socket → | `request:create` `{roomId, track}` | any member |
| socket ← | `request:new` `{request}` | the host |
| socket → | `request:resolve` `{requestId, accept}` | host only |
| socket ← | `request:resolved` `{requestId, status}` | everyone |
| REST | `GET /api/v1/rooms/:roomId/requests` | any member |

Accepting a request calls the existing `playback.changeTrack` — a request is a proposal to
run a command the host already has.

### Rules that need to hold

- **Membership is checked server-side on every event**, the same way playback already
  re-checks host ownership against the database. The socket's identity comes from the
  verified JWT; the room never comes from the client.
- **Rate limits**, reusing `allowSocketEvent`: chat 30/min, typing 60/min, requests 10/min.
  Chat is the first endpoint in this app where a bored user can generate unbounded rows.
- **A private room never appears in anyone's live feed.** Only `isPrivate: false` rooms
  surface, and the feed returns the room code with them, because a public room's code is
  not a secret.
- **Following is not mutual and needs no approval.** No follow requests, no blocking in
  v1 — but blocking is the first thing to add if this ever meets strangers.
- **Messages are trimmed, length-checked, and never HTML.** They render as text in a
  React Native `<Text>`, so there is no injection surface, but the length cap is what
  keeps one person from posting a novel into everyone's scrollback.

### Files

```
server/src/modules/chat/
  chat.service.ts      send, list with cursor pagination
  chat.socket.ts       chat:send, chat:typing
  chat.controller.ts   GET history
  chat.routes.ts
  chat.schema.ts       zod

server/src/modules/social/
  follow.service.ts    follow, unfollow, lists, live feed
  follow.controller.ts
  follow.routes.ts
  follow.schema.ts

server/src/modules/requests/
  request.service.ts
  request.socket.ts
  request.controller.ts / routes / schema
```

Plus: the three models and a migration, `socket.events.ts` extended with the new events,
registration in `socket.server.ts` and `app.ts`, and one new idea in the socket layer —
**every socket joins a `user:<id>` channel on connect.** That is what lets the server
reach a person rather than a room, and it is the foundation direct messages and
notifications would both build on later.

---

## Frontend

Once the backend is real, the app work in order:

1. **Chat in the room.** A sheet that pulls up over the room screen rather than a separate
   tab — the point is talking *while* listening, and a tab would mean leaving the player.
   Unread count on the handle. Messages carry the position they were sent at, shown as a
   timecode beside each one.
2. **Track requests.** A member's "Choose a track" button becomes "Request a track". The
   host sees pending requests as a small stack above the transport, each accepted with one
   tap.
3. **Follows.** A profile screen per user, reachable from the member list. The `Recent`
   tab gains a second section: *live now*, the people you follow who are hosting.
4. **Reactions.** A long-press on the ring drops an emoji at the current second; it drifts
   up the video stage. Late joiners see each one as they reach its timestamp.

Design notes for when we get there: chat is cool-toned, because it belongs to the room
rather than to this device; your own messages are the one warm thing in the transcript.
Reactions inherit the same legend — yours warm, theirs cool.

---

## Order of work

1. Models + migration
2. Chat: service, socket handlers, history endpoint
3. Follows: service, routes, live feed
4. Track requests: service, socket handlers
5. Tests for each service, e2e script for chat across two clients
6. Then the app, in the order above
