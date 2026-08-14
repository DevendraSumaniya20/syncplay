# SyncPlay QA Plan

Test cases by area, the defects they exposed, and where each is guarded.

| Suite | Command | Needs |
| --- | --- | --- |
| Unit — server | `cd server && npm test` | nothing |
| Unit — app | `npm test` | nothing |
| Sync acceptance | `cd server && npm run test:e2e` | running server |
| QA regression | `cd server && npm run test:qa` | running server |

`test:qa` takes about two minutes: it waits out real rate-limit windows and the real 20-second host grace period rather than mocking them.

---

## Defects found and fixed

Nine, ordered by severity. Each has a regression case.

### D-1 · High · A removed member kept receiving the room
`removeMember` deleted the database row but left the member's socket subscribed to the room channel. They stopped being a member on paper while still receiving every play, pause, seek and track change — including in a private room they had just been thrown out of.

**Fix** — `evictUserFromRoom` (`server/src/sockets/socket.rooms.ts`) removes every socket that user holds, across instances via `fetchSockets`. Presence is cleared too. The `room:user-left` broadcast goes out *before* the eviction so the removed client still learns why.
**Guarded by** QA-33, QA-34.

### D-2 · High · Track duration was always the previous video's
`RoomScreen.changeTrack` called `player.getDuration()` while the player still held the *old* video, and sent that as the new track's length. Every track after the first was stored with the wrong duration, which then drove seek clamping and the progress bar.

**Fix** — change-track no longer sends a duration. The host reports the real one via `playback:report-duration` once the player has loaded the video (`onReady`, and `onChangeState === 'playing'` since `onReady` does not refire on a videoId change). The server ignores reports for a track the room has already left.
**Guarded by** QA-28, QA-29.

### D-3 · High · Bad input reported as a server fault
Zod errors thrown inside socket handlers were not `AppError`, so they fell through to the generic branch: the client got `INTERNAL_ERROR / "Something went wrong"` for a malformed room code or a non-numeric position, and every one logged at error level as an unexpected server fault.

**Fix** — one shared mapper, `toSocketError` (`server/src/sockets/socket.errors.ts`), turns a `ZodError` into `VALIDATION_FAILED` with the offending field. Both handler modules use it.
**Guarded by** QA-12, QA-26, QA-27.

### D-4 · High · Host disconnect never handed over the room (PRD §29)
`pickSuccessorHost` and `forceTransferHost` existed; nothing called them. A host closing the app left the room permanently frozen — nobody could play, pause, or end it.

**Fix** — `host.watchdog.ts` schedules a promotion when the host goes offline and cancels it if they return. A 20-second grace period, because the common mobile case is a tunnel or a screen lock, and handing the room away for a two-second blip is worse than waiting. The promotion re-checks presence, room status and current host before acting.
**Guarded by** QA-41 (stays gone → handover), QA-42 (returns in time → keeps it).

### D-5 · Medium · A socket outlived its access token
The token was verified once at handshake and never again. A connection authenticated at 09:00 still had host powers hours later, after the token expired and even after sign-out.

**Fix** — expiry is stored on the socket at handshake and checked before every privileged playback event. `TOKEN_EXPIRED` tells the client to refresh and reopen the socket, which `useRoomSocket` now does, resyncing afterwards.

### D-6 · Medium · A seek took up to a second to land
The correction loop only ran on its 1s interval, so a host's seek looked like a freeze on every other device before the position snapped.

**Fix** — `usePlaybackSync` compares immediately whenever new playback state arrives, and only then falls back to the interval.

### D-7 · Medium · Pause left other players wherever they were
Correction ran only while playing. A pause updated the state but never moved the player, so a device that had drifted stayed visibly wrong until playback resumed.

**Fix** — a pause with a position beyond the deadband now seeks the player to it.

### D-8 · Medium · Ended rooms stayed alive in Redis
`endRoom` cleared presence but left playback state behind, and `room:sync-request` only checked membership, not room status. A client reconnecting after a room ended got live state back and resumed playing.

**Fix** — `endRoom` clears playback state; `room:sync-request` rejects an ended room.
**Guarded by** QA-38.

### D-9 · Low · Capacity check could be raced past
`joinRoomByCode` counted members and inserted in two separate statements. Two simultaneous joins into the last slot both saw room and both got in.

**Fix** — count and insert in one serializable transaction; the loser gets `This room is full`.
**Guarded by** QA-16.

### Also fixed, outside the product
- `npm run status:watch` reported `Redis DOWN` on every refresh after the first — it called `connect()` on an already-connected client. Now connects only when idle.
- The QA suite reused a real YouTube id, so track metadata leaked between runs and the duration cases passed or failed depending on run order. Each run now uses its own external id.

---

## Case list

### Authentication
| # | Case | Expected |
| --- | --- | --- |
| QA-01 | Register with an existing email | 409 |
| QA-02 | Log in with the wrong password | 401 |
| QA-03 | Unknown email vs wrong password | Identical status and message — no account enumeration |
| QA-04 | Protected route, no token | 401 |
| QA-05 | Protected route, forged token | 401 |
| QA-06 | Refresh | Rotates; the presented token dies |
| QA-07 | Replay a consumed refresh token | Every session for that user is revoked |
| QA-08 | Socket with no token | Rejected at handshake |
| QA-09 | Socket with a forged token | Rejected at handshake |

### Rooms
| # | Case | Expected |
| --- | --- | --- |
| QA-10 | Generated code | Six characters, no 0/O/1/I/L |
| QA-11 | Join a nonexistent code | "No room exists with that code" |
| QA-12 | Join a malformed code | Validation error, not a server fault |
| QA-13 | Host joins its own room | One member |
| QA-14 | Second person joins | Both listed |
| QA-15 | Rejoin | No duplicate member |
| QA-16 | Join a full room | "This room is full" |
| QA-17 | Non-member reads room | 403 |
| QA-18 | Non-host ends room | 403 |
| QA-19 | Non-host removes a member | 403 |
| QA-20 | Remove the host | 400 |

### Playback
| # | Case | Expected |
| --- | --- | --- |
| QA-21 | Play with no track loaded | "No track is loaded in this room" |
| QA-22 | Host loads a track | Track stored, state reset |
| QA-23 | Non-host pauses | Refused |
| QA-24 | Non-host changes track | Refused |
| QA-25 | Non-member drives playback | Refused |
| QA-26 | Non-numeric position | Validation error |
| QA-27 | Negative position | Validation error |
| QA-28 | Duration reported after load | Stored against the live track |
| QA-29 | Duration reported for an old track | Ignored; live track untouched |
| QA-30 | Seek past the end | Clamped to duration |
| QA-31 | Pause then play | Position holds, then advances |
| QA-32 | Host seeks | Other client receives it |

### Membership
| # | Case | Expected |
| --- | --- | --- |
| QA-33 | Removed member | Receives no further broadcasts |
| QA-34 | Removed member reads room | 403 |
| QA-35 | Transfer host | Old host loses transport, new host gains it |

### Lifecycle
| # | Case | Expected |
| --- | --- | --- |
| QA-36 | End room | `room:ended` broadcast |
| QA-37 | Rejoin an ended room | Refused |
| QA-38 | Resync an ended room | Refused |
| QA-41 | Host disconnects and stays gone | Longest-standing member promoted |
| QA-42 | Host reconnects inside the grace period | Keeps the room |

### Abuse resistance
| # | Case | Expected |
| --- | --- | --- |
| QA-39 | 25 rapid logins | Some 429 |
| QA-40 | 200 rapid seeks on one socket | Throttled |

---

## Not covered

Honest gaps, so nobody reads a green run as more than it is.

- **The UI itself.** Every case above drives the API and socket layer. No test taps a button — sign-in, room entry, the transport, and the drift readout are verified by hand. A device-automation layer (Maestro or Detox) is the missing piece.
- **The YouTube player.** Mocked in Jest and untouched by the e2e suites. Whether the iframe honours a seek on a real device is not asserted anywhere.
- **Multi-instance behaviour.** Everything runs against a single server process. The Redis adapter and `fetchSockets` are written for horizontal scale but that scale is untested. The host watchdog's timers are per-process — see the note in `host.watchdog.ts`.
- **Network faults.** Reconnect is tested by closing a socket cleanly, which is not the same as a flaky tunnel, a captive portal, or high jitter.
- **Load.** No test says what happens with 50 people in a room or 500 rooms at once.
- **Token expiry in practice (D-5).** The check is unit-obvious but the 15-minute wait makes it awkward to assert in the suite; it is verified by reading, not by running.
