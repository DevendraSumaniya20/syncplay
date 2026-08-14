# SyncPlay

Listen to the same track, at the same second, with people who aren't in the room.

The server is a **clock and state coordinator**, never an audio pipe. It broadcasts *which* track, *where* in it, and *whether it is playing*; every device plays the media itself. No audio is captured, proxied, or re-streamed (PRD §2, §37).

```
                 SERVER
          track · position · playing · timestamp
                    │
         ┌──────────┴──────────┐
      CLIENT A              CLIENT B
      player A              player B
         └──── same media ────┘
```

## Layout

| Path | What lives there |
| --- | --- |
| `server/` | Node + TypeScript API, Socket.IO, Prisma, Redis — see `server/README.md` |
| `src/` | React Native app |
| `design/prd.md` | Product requirements |
| `docker-compose.yml` | PostgreSQL + Redis for local work |

## Run it

```bash
# 1. Infra
docker compose up -d

# 2. Server
cd server
npm install
npm run prisma:migrate -- --name init   # first time only
npm run dev                             # http://localhost:4000

# 3. App (new terminal, repo root)
npm install
bundle exec pod install --project-directory=ios   # iOS only, after new native deps
npm run ios      # or: npm run android
```

`src/config.ts` derives the server host from the Metro bundle URL, so a **physical device** on the same Wi-Fi connects with no edit — the machine serving the bundle is the machine running the server. Simulators and emulators fall back to `localhost` / `10.0.2.2`.

An **Android device on USB** needs one extra step, because the CLI tunnels Metro over the cable (`adb reverse tcp:8081`) — so the bundle URL reads `localhost` and the API would follow it to the phone's own loopback. Tunnel the API port too:

```bash
npm run android:device   # adb reverse for 8081 + 4000, then run-android
```

Two more things a real device needs that a simulator does not:

- **Android** blocks plain HTTP. `android/app/src/main/res/xml/network_security_config.xml` permits cleartext to local addresses only; add your laptop's IP there if DHCP moves it off `192.168.1.11`.
- **iOS** allows it already via `NSAllowsLocalNetworking` in `ios/SyncWithMe/Info.plist`.

Set `API_URL_OVERRIDE` in `src/config.ts` to pin a fixed address instead (a deployed URL, or a LAN IP when the phone is not on Metro's network).

## Tests

| Command | Where | Covers |
| --- | --- | --- |
| `npm test` (root) | app | Sync math, room store, timecode and link parsing |
| `npm test` (server) | server | Playback clock projection, room-code generation |
| `npm run test:e2e` (server) | server | Two clients against a live server: late join, host controls, authorization, drift, reconnect, presence |

## How the sync works

The server stores one clock reading per room: *at `serverTimestamp`, the track was at `position` and `isPlaying`*. Positions are projected forward to the moment of sending, so a late joiner lands where the room actually is rather than at 00:00.

Each client:

1. **Measures its clock offset** against the server (`time:ping`, NTP-style). Phone clocks drift by seconds; skipping this step puts every listener off by exactly their own drift.
2. **Derives the expected position** from the last playback message plus elapsed *server* time.
3. **Corrects on the `room:sync` beacon** — under 300ms, leave it alone; past 1s, seek.

The room screen shows this working: the transport carries a live drift readout, so "we are hearing the same instant" is visible rather than assumed.

YouTube only accepts discrete playback rates, so the gradual "speed up 2%" correction in PRD §10 is not available on this source. Medium drift is surfaced honestly instead of being smoothed away, and only genuinely audible drift triggers a seek.

## Status

| Phase | State |
| --- | --- |
| 1 — Backend foundation | Done. Auth, JWT + rotating refresh, socket handshake auth |
| 2 — Room system | Done. Create, join, leave, kick, transfer host, presence |
| 3 — Playback sync | Done. Play/pause/seek/track change, drift beacon, verified with two clients |
| 4 — React Native | Done. Sign in, home, create, join, room screen with YouTube player |
| 5 — Reliability | Partial. Reconnect, heartbeat, app-resume resync done; host-disconnect auto-transfer (§29) not yet wired |
| 6 — Notifications | Not started |

## Known gaps

- **Host disconnect** does not yet promote a successor. `pickSuccessorHost` and `forceTransferHost` exist in `server/src/modules/rooms/room.service.ts`; nothing calls them on disconnect.
- **Tokens live in AsyncStorage**, which is not encrypted. Move to Keychain/Keystore before this handles anything sensitive.
- **Track metadata is typed in by the host.** There is no YouTube search or oEmbed title lookup yet.
- **`npm audit`** reports 9 high-severity advisories, all reaching one `image-size` DoS bug through Metro. Metro is a dev-time bundler and is not part of the shipped app.
