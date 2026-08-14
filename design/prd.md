PRD — Synchronized Music Listening App

Product name: SyncPlay
Platform: React Native (iOS + Android)
Backend: Node.js + TypeScript + Socket.IO
Database: PostgreSQL
Cache / real-time state: Redis
Authentication: JWT + refresh tokens
MVP goal: Allow multiple users to join a room and listen to the same supported music/video content in synchronized playback.

1. Product Vision

SyncPlay allows users to create or join a private listening room where everyone experiences the same track at approximately the same playback position.

Example:

User 1
│
│ Creates Room
▼
┌──────────────────────────┐
│ Room: ABC123 │
│ │
│ 🎵 Song A │
│ ▶ Playing │
│ Position: 01:32 │
└────────────┬─────────────┘
│
Real-time Sync
│
┌─────┴─────┐
▼ ▼
User 2 User 3

When a new user joins, they should automatically receive the current playback state and start close to the correct position.

2. Important Product Constraint

The application must not capture arbitrary audio from YouTube, Spotify, Instagram, browser apps, etc. and redistribute that audio through our server.

Instead:

❌ User 1's audio
↓
Capture
↓
Our Server
↓
Stream to User 2

is not the architecture.

The intended architecture is:

              Our Server
                  │
       Playback state + metadata
                  │
        ┌─────────┴─────────┐
        ▼                   ▼
     User 1              User 2
        │                   │

Supported player Supported player
│ │
└──── Same content ─┘

The server synchronizes state, not copyrighted audio.

3. MVP Features
   3.1 Authentication

Users can:

Register
Login
Logout
Refresh access token
View profile
Update profile
Delete account

User model:

User
├── id
├── name
├── email
├── avatar
├── createdAt
└── updatedAt 4. Create Listening Room

User can create a room.

Example:

Create Room

Room Name:
[ Friday Music 🎵 ]

Privacy:
○ Public
● Private

[ Create Room ]

Backend generates:

roomId
roomCode
hostUserId

Example:

Room ID: 82f7...
Room Code: ABC123 5. Join Room

User can enter:

Enter Room Code

[ ABC123 ]

[ Join Room ]

Backend validates:

Room exists
Room is active
User is allowed to join
Room capacity has not been reached

Then the user receives the current room state.

6. Room Screen

The primary screen contains:

┌─────────────────────────────┐
│ ← Friday Music 👥 4 │
├─────────────────────────────┤
│ │
│ Album Art │
│ │
│ Song Name │
│ Artist Name │
│ │
│ ─────────●──────────── │
│ 01:32 04:23 │
│ │
│ ◀ ▶ ▶ │
│ │
├─────────────────────────────┤
│ People Listening │
│ │
│ 🟢 User 1 Host │
│ 🟢 User 2 │
│ 🟢 User 3 │
└─────────────────────────────┘ 7. Host Controls

Initially, only the host can control playback.

Host can:

Play
Pause
Seek
Change track
Skip
Previous
Change playback source
End room
Transfer host

When host presses pause:

Host
↓
pause()
↓
Socket.IO
↓
Server
↓
All connected users
↓
pause() 8. Playback Synchronization

This is the core feature.

The server should maintain:

interface PlaybackState {
trackId: string;
source: "youtube" | "spotify" | "other";
position: number;
isPlaying: boolean;
serverTimestamp: number;
}

Example:

{
"trackId": "abc123",
"source": "youtube",
"position": 92.4,
"isPlaying": true,
"serverTimestamp": 1786614320000
} 9. Synchronization Algorithm

Do not continuously send playback position every 50–100 ms.

Instead, send state changes and periodic synchronization.

Example:

Host starts playback
↓
Server records:
position = 92.4
isPlaying = true
timestamp = T
↓
Broadcast state
↓
Clients calculate current position

Client calculation:

currentPosition =
serverPosition +
(currentTime - serverTimestamp)

If:

serverPosition = 92
elapsed = 3

then:

currentPosition = 95 10. Drift Correction

Different devices will slowly become unsynchronized.

Example:

User 1 → 02:10.000
User 2 → 02:10.350
User 3 → 02:09.700

The client should periodically compare its position with the server's expected position.

If difference is small:

< 300ms

gradually correct playback.

If difference is large:

> 1 second

perform a hard seek.

Example:

Expected: 125.4 sec
Actual: 123.8 sec

Difference: 1.6 sec

→ seek(125.4) 11. Real-Time Presence

The room should show who is online.

Example:

🟢 Devendra
🟢 Rahul
🟢 Amit
⚫ Jay

Server tracks:

connected
disconnected
lastSeen

Socket.IO events:

user:join
user:leave
user:online
user:offline 12. Background / Closed App Behavior

The app should support the best behavior allowed by the platform.

App open

Full synchronization:

Server
↓
React Native
↓
Player
App background

Use platform-supported background audio mechanisms where applicable.

App completely terminated

Do not assume the server can force arbitrary third-party apps such as YouTube or Spotify to start playback.

Instead:

User returns to SyncPlay
↓
Fetch current room state
↓
Calculate current position
↓
Resume synchronization

Push notification can be used to tell users:

"Rahul started playing a new song."

13. Track / Media Model
    interface Track {
    id: string;
    source: "youtube" | "spotify";
    externalId: string;
    title: string;
    artist?: string;
    artworkUrl?: string;
    duration?: number;
    }

Example:

{
"source": "youtube",
"externalId": "dQw4w9WgXcQ",
"title": "Example Song",
"artist": "Example Artist"
}

The backend stores the identifier and metadata, not the audio file.

14. Room Model
    interface Room {
    id: string;
    code: string;
    name: string;
    hostUserId: string;
    status: "active" | "ended";
    maxUsers: number;
    createdAt: string;
    updatedAt: string;
    }
15. Room Member Model
    interface RoomMember {
    id: string;
    roomId: string;
    userId: string;
    role: "host" | "member";
    joinedAt: string;
    lastSeenAt: string;
    }
16. Backend Architecture

Recommended:

                    ┌───────────────┐
                    │ React Native  │
                    │      App      │
                    └───────┬───────┘
                            │
                     HTTPS / WSS
                            │
                            ▼
                 ┌────────────────────┐
                 │   Node.js Server   │
                 │    TypeScript      │
                 ├────────────────────┤
                 │ REST API            │
                 │ Socket.IO           │
                 │ Auth                │
                 │ Room Manager        │
                 │ Playback Manager    │
                 └─────────┬──────────┘
                           │
             ┌─────────────┴─────────────┐
             ▼                           ▼
       ┌───────────┐               ┌───────────┐
       │ PostgreSQL│               │   Redis   │
       │           │               │           │
       │ Users     │               │ Room state│
       │ Rooms     │               │ Presence  │
       │ Members   │               │ Pub/Sub   │
       └───────────┘               └───────────┘

17. REST API
    Authentication
    POST /api/v1/auth/register
    POST /api/v1/auth/login
    POST /api/v1/auth/refresh
    POST /api/v1/auth/logout
    GET /api/v1/auth/me
    Rooms
    POST /api/v1/rooms
    GET /api/v1/rooms/:roomId
    POST /api/v1/rooms/join
    DELETE /api/v1/rooms/:roomId
    Members
    GET /api/v1/rooms/:roomId/members
    DELETE /api/v1/rooms/:roomId/members/:userId
    POST /api/v1/rooms/:roomId/transfer-host
    Tracks
    POST /api/v1/rooms/:roomId/track
    GET /api/v1/rooms/:roomId/track
18. Socket.IO Events
    Client → Server
    room:join
    room:leave

playback:play
playback:pause
playback:seek
playback:change-track

room:sync-request
room:heartbeat
Server → Client
room:state
room:user-joined
room:user-left

playback:play
playback:pause
playback:seek
playback:track-changed

room:sync
room:error 19. Example Socket Flow
User joins
Client

socket.emit("room:join", {
roomCode: "ABC123"
});

Server:

Validate JWT
↓
Find room
↓
Add member
↓
Get playback state
↓
Return room state

Response:

{
"room": {
"id": "room123",
"name": "Friday Music"
},
"playback": {
"trackId": "track123",
"position": 95.2,
"isPlaying": true,
"serverTimestamp": 1786614320000
}
} 20. Play Event

Client:

socket.emit("playback:play", {
roomId,
position: 95.2
});

Server:

Authenticate
↓
Verify host
↓
Update Redis state
↓
Broadcast
io.to(roomId).emit("playback:play", {
position: 95.2,
serverTimestamp: Date.now()
}); 21. Pause Event
socket.emit("playback:pause", {
roomId,
position: 124.8
});

Server broadcasts:

io.to(roomId).emit("playback:pause", {
position: 124.8,
serverTimestamp: Date.now()
}); 22. Seek Event
socket.emit("playback:seek", {
roomId,
position: 240.5
});

Server:

Validate host
↓
Update state
↓
Broadcast

All clients:

player.seekTo(240.5); 23. Redis Data

For active rooms, Redis can hold something like:

room:{roomId}:state

Value:

{
"trackId": "track123",
"position": 120,
"isPlaying": true,
"serverTimestamp": 1786614320000
}

Presence:

room:{roomId}:users

This makes synchronization fast without hitting PostgreSQL for every playback event.

24. PostgreSQL Tables
    users
    id
    name
    email
    password_hash
    avatar_url
    created_at
    updated_at
    rooms
    id
    code
    name
    host_user_id
    status
    max_users
    created_at
    updated_at
    room_members
    id
    room_id
    user_id
    role
    joined_at
    last_seen_at
    tracks
    id
    source
    external_id
    title
    artist
    artwork_url
    duration
    created_at
    room_history

Optional for later:

id
room_id
track_id
started_at
ended_at 25. Security Requirements

Since you're also preparing for FinTech-style React Native security, I'd build this properly.

Authentication
Short-lived access token
Refresh token
JWT validation
Token rotation
Logout invalidation
WebSocket

Every Socket.IO connection must authenticate.

Client
↓
JWT
↓
Socket.IO handshake
↓
Authentication middleware
↓
Connection

Never trust:

userId
roomId
role

from the client without server-side validation.

26. Authorization

Only host can:

play
pause
seek
change track
remove users
end room
transfer host

Regular member:

join
leave
view state
listen

Server must enforce this.

27. Rate Limiting

Protect endpoints such as:

login
register
join room
create room

And Socket.IO events such as:

playback:seek
playback:play
playback:pause

A malicious client shouldn't be able to send thousands of events per second.

28. Reconnection

This is extremely important.

If User 2 loses internet:

CONNECTED
↓
NETWORK LOST
↓
RECONNECTING
↓
CONNECTED

After reconnect:

socket.emit("room:sync-request")

Server returns the latest state.

Client calculates:

currentPosition =
serverPosition +
elapsedTime

and corrects the player.

29. Handling Host Disconnect

If host leaves:

Host
↓
Disconnect
↓
Server detects
↓
Select next eligible member
↓
Transfer host
↓
Broadcast

Example:

Host: Devendra ❌

New Host: Rahul 30. Notifications

Push notifications can be added later.

Examples:

🔔 Rahul joined your music room.

🔔 Devendra started a new track.

🔔 Your friend is listening now.

Technology:

Firebase Cloud Messaging

- Apple Push Notification Service

31. React Native App Structure

I recommend:

src/
├── app/
│ ├── navigation/
│ └── providers/
│
├── screens/
│ ├── auth/
│ ├── home/
│ ├── create-room/
│ ├── join-room/
│ └── room/
│
├── components/
│ ├── Player/
│ ├── RoomHeader/
│ ├── MemberList/
│ └── TrackInfo/
│
├── services/
│ ├── api/
│ ├── socket/
│ ├── auth/
│ └── notifications/
│
├── store/
│ ├── auth/
│ └── room/
│
├── hooks/
│ ├── useSocket/
│ ├── useRoom/
│ └── usePlaybackSync/
│
├── types/
└── utils/ 32. Backend Structure
server/
├── src/
│ ├── config/
│ │
│ ├── modules/
│ │ ├── auth/
│ │ │ ├── auth.controller.ts
│ │ │ ├── auth.service.ts
│ │ │ ├── auth.routes.ts
│ │ │ └── auth.schema.ts
│ │ │
│ │ ├── rooms/
│ │ │ ├── room.controller.ts
│ │ │ ├── room.service.ts
│ │ │ ├── room.routes.ts
│ │ │ └── room.schema.ts
│ │ │
│ │ └── playback/
│ │ ├── playback.service.ts
│ │ └── playback.socket.ts
│ │
│ ├── sockets/
│ │ ├── socket.server.ts
│ │ ├── socket.auth.ts
│ │ └── socket.events.ts
│ │
│ ├── database/
│ ├── redis/
│ ├── middleware/
│ ├── utils/
│ └── server.ts
│
├── prisma/
│ └── schema.prisma
│
└── package.json 33. MVP Development Phases
Phase 1 — Backend Foundation

Build:

Node.js
TypeScript
Express
PostgreSQL
Prisma
Redis
Socket.IO
JWT authentication
Phase 2 — Room System

Build:

Create room
Join room
Leave room
Room code
Members
Host
Phase 3 — Playback Synchronization

Build:

Play
Pause
Seek
Track change
Playback timestamp
Drift correction
Sync on join
Phase 4 — React Native

Build:

Login
Home
Create room
Join room
Room screen
Player
Member list
Phase 5 — Reliability

Build:

Reconnection
Heartbeat
Host disconnect
Error handling
Network recovery
Background behavior
Phase 6 — Notifications

Build:

FCM
APNs
Room notifications
Track-change notifications 34. MVP Acceptance Criteria

The MVP is considered successful when:

Room

User can create a room.
User can share a room code.
Another user can join.
Members are visible in real time.

Playback

Host can play.
Host can pause.
Host can seek.
Host can change tracks.
Other users receive changes within a short latency window.

Synchronization

If host is at:

02:30

and a new user joins, the new user should begin close to:

02:30 + network/join delay

not from:

00:00

Recovery

If a client disconnects and reconnects, it should automatically synchronize with the latest room state.

35. Important Future Features

After MVP:

👥 Public rooms
🔗 Invite links
💬 Room chat
❤️ Reactions
🎤 Voice chat
🎵 Queue
📜 Listening history
👑 Host transfer
🎧 Multiple hosts
🔊 Volume sync
📱 Lock-screen controls
🔔 Push notifications
🌐 Web client

A particularly interesting future feature would be:

"Follow my listening"

User 1:

🎵 Currently listening
Song A

User 2 taps:

[ Join & Listen ]

and immediately enters the same synchronized session.

36. Recommended MVP Stack
    Layer Technology
    Mobile React Native + TypeScript
    Navigation React Navigation
    State Zustand
    API Axios
    Real-time Socket.IO
    Backend Node.js + TypeScript
    HTTP Express
    Database PostgreSQL
    ORM Prisma
    Cache Redis
    Auth JWT + Refresh Token
    Push FCM + APNs
    Deployment Docker
    API documentation Swagger/OpenAPI
37. The Core Technical Principle

The most important thing for Claude to understand while implementing this project is:

Do not build an audio interception/recording/relay system. Build a playback synchronization system.

The server is essentially a clock + state coordinator:

                 ┌──────────────┐
                 │   SERVER     │
                 │              │
                 │ Track        │
                 │ Position     │
                 │ Playing      │
                 │ Timestamp    │
                 └──────┬───────┘
                        │
             ┌──────────┴──────────┐
             ▼                     ▼
         CLIENT A              CLIENT B
             │                     │
         Player A              Player B
             │                     │
             └──── Same media ────┘

That's the architecture I'd give Claude. Start with the backend + Socket.IO room synchronization first, then build the React Native player on top of it. This will also make it much easier to test synchronization with two simulators/physical devices before dealing with external media-provider integrations.
