# SyncPlay — UI design

A design direction for the app in `src/`. Written to be built from: every token has a
value, every screen has a layout, every state has copy.

---

## 1. The thesis

Every music app draws a progress bar. The one thing SyncPlay knows that no other player
knows is **whether you and someone two thousand kilometres away are hearing the same
instant**.

So the transport is not a bar. It is an instrument that shows alignment, and the room
screen is built around it. Everything else in the app stays quiet so that instrument can
be loud.

Three rules follow from that, and the rest of this document is their consequences:

1. **Drift is the subject, not a diagnostic.** It belongs in the transport at full size,
   not in a debug panel.
2. **Colour says whose it is.** Warm is this device. Cool is the room. Nothing else earns
   a hue.
3. **In sync is a visual collapse.** When you are aligned, two marks become one mark. You
   should be able to read the room from across a table, without text.

---

## 2. Palette

The ground is a deep dusk blue-violet rather than black. Black is a background; dusk is a
time of day, and this is an app people open at night to listen with someone whose sky is
a different colour. It also gives the two accents somewhere to sit — they read as lights
in a room rather than stickers on a void.

| Token | Hex | Role |
| --- | --- | --- |
| `ink` | `#0F1222` | App ground. Deep dusk, blue-violet, never pure black. |
| `panel` | `#171B33` | Cards, sheets, the video stage's backing. |
| `panelHi` | `#1F2440` | Raised surfaces: inputs, secondary buttons, pressed states. |
| `line` | `#2C3357` | Hairlines, ring tracks, dividers. |
| `bone` | `#ECEAF2` | Primary text. |
| `boneDim` | `#9A9CB8` | Secondary text, supporting copy. |
| `boneFaint` | `#5C608A` | Labels, disabled text, empty-state type. |
| `you` | `#FFA46B` | **This device.** Warm. Your tick, your position, your controls. |
| `room` | `#7BE0D6` | **The room.** Cool. The shared clock, other listeners, live state. |
| `alert` | `#E2604F` | Errors only. Never decorative, never a third accent. |

**The two-temperature rule.** `you` and `room` are not a palette, they are a legend. A
warm element always means *this phone*; a cool element always means *everyone else and
the clock you are all following*. This is what makes the sync state readable without
reading: when you are locked, your warm tick lands on the room's cool mark and the eye
sees a single dot with a warm core. Falling behind literally separates the temperatures.

Because of this, **no other element in the app may use a hue.** Not the buttons, not the
headings, not the room codes. Spend it all on the ring.

`alert` is the one exception, and it is allowed only on error text and the error banner —
places where the app has stopped talking about sync entirely.

---

## 3. Type

> **Shipped on platform faces.** The three families below are the direction; the app
> currently renders them as System / System / Menlo-or-monospace, mapped in `src/theme.ts`
> as `font.display`, `font.body`, `font.data`. Every screen reads those three values, so
> dropping the real .ttf files into `assets/fonts`, listing them in
> `react-native.config.js` and changing three strings is the whole swap.

| Role | Face | Why |
| --- | --- | --- |
| Display | **Bricolage Grotesque** | A variable grotesque with a real width axis. The wordmark and the room name can stretch to fill their measure, which is a typographic gesture no static face can make. Used in exactly two places so it stays a gesture and not a texture. |
| Body | **Inter** | Sober, boring on purpose, excellent at 15px on a phone. It carries meaning; it does not perform. |
| Data | **IBM Plex Mono** | Timecodes, room codes, drift readouts, section labels. Tabular figures are the functional requirement: a timecode whose digits change width jitters once a second, which is intolerable in an app whose whole subject is the second. |

### Scale

| Name | Face | Size / line | Tracking | Used for |
| --- | --- | --- | --- | --- |
| `wordmark` | Bricolage 700, width 125 | 40 / 40 | −1.5 | "SyncPlay" on the auth screens. Once. |
| `display` | Bricolage 700 | 34 / 38 | −1.2 | Home headline, room name in the header |
| `title` | Inter 600 | 22 / 28 | −0.4 | Track title, screen titles |
| `body` | Inter 400 | 15 / 22 | 0 | Sentences |
| `label` | Plex Mono 500 | 11 / 14 | 1.6, uppercase | Section labels, eyebrows, buttons |
| `code` | Plex Mono 600 | 20 / 24 | 4.0, uppercase | Room codes. Wide tracking so a code can be read aloud down a phone line. |
| `timecode` | Plex Mono 500 | 13 / 16 | 1.0, tabular | Elapsed and total time |
| `readout` | Plex Mono 600 | 26 / 30 | 0.5, tabular | The big time in the ring |

Fonts to bundle in `react-native.config.js` → `assets`:
`BricolageGrotesque-Bold.ttf`, `Inter-Regular.ttf`, `Inter-SemiBold.ttf`,
`IBMPlexMono-Medium.ttf`, `IBMPlexMono-SemiBold.ttf`.

---

## 4. The signature: the Phase Ring

The single memorable element. It replaces the progress bar and the transport row with one
instrument that answers three questions at a glance: *how far into the track are we*,
*is everyone together*, and *what can I press*.

```
                   room playhead
                        │
                ╭───────┴───────╮        ← outer arc: track progress
              ╱      · ● ·        ╲      ← inner ring: phase, one tick per listener
            │       ╭───────╮       │
            │       │       │       │
            │       │  ▶    │       │    ← centre: transport (host) / re-align (member)
            │       │       │       │
            │       ╰───────╯       │
              ╲                   ╱
                ╰───────────────╯
              01:24           04:37
                   IN SYNC
```

### Anatomy

**Outer arc — where the track is.** A 3px stroke on `line`, filled clockwise from 12
o'clock in `room`. Progress is the room's position, never this device's, so two phones
side by side draw the same arc even mid-correction.

**Inner ring — who is where.** A 1px `line` circle 14px inside the arc. 12 o'clock is the
room's playhead, and a tick's angle is its drift:

```
angle = clamp(driftSeconds / 2, -1, 1) × 30°
```

±2 s maps to ±30°, and anything worse pins at the edge. Two seconds is roughly where a
shared listen stops feeling shared, so the ring spends its whole resolution on the range
that matters instead of wasting it on drift nobody can hear.

- The room's mark is `room`, 5px, fixed at 12 o'clock.
- Your tick is `you`, 8px, drawn last so it sits on top of that mark rather than behind it.
- Locked, the two stack — the collapse.

> **Built as one tick, not one per listener.** This section first called for a tick per
> person in the room. The server does not support it: it broadcasts one clock for the room,
> not a reading per device, so every other listener's tick would be invented. The ring
> therefore plots this device against the room, and the member list carries who else is
> present. Restoring the original idea needs each client to report its measured drift on
> the heartbeat it already sends, and the server to fan those readings out with room state.

**Centre — the control.** A 92px disc.

- Host: `▶` / `❚❚` in `ink` on a `you` fill. The warm fill is honest — the host's device
  is the one that decides.
- Member: `⟲` outline in `you` on `panelHi`, meaning *re-align me*. It is the only
  playback control a member owns, so it gets the same real estate the host's play button
  gets rather than being demoted to a link.

**Below the ring.** Elapsed and total in `timecode`, then one line of status in `label`:

| State | Text | Colour |
| --- | --- | --- |
| Locked | `IN SYNC` | `room` |
| Drifting | `BEHIND 0.4S` / `AHEAD 0.4S` | `boneDim` |
| Correcting | `CATCHING UP` | `you` |
| Paused | `PAUSED` | `boneFaint` |
| No track | `NO TRACK` | `boneFaint` |

**Skip controls.** `−15` and `+15` sit outside the ring at 8 and 4 o'clock as 56px
outlined circles, host only. Outside the ring, not inside it, so the instrument stays
readable and the thumb targets stay 44pt-plus.

### States

| State | Ring behaviour |
| --- | --- |
| Playing, locked | Arc advances. Ticks stacked at 12. Ring stroke breathes (§7). |
| Playing, drifting | Your tick eases off centre. Status line names the direction. |
| Correcting | Your tick travels back to 12 over ~600ms rather than jumping — a seek you can see is a seek you trust. |
| Paused | Breathing stops. Arc holds. Ticks stay where they are. |
| No track | Arc is `line` at full circle, centre disc is `panelHi`, centre glyph `boneFaint`. Host sees `Choose a track` beneath. |
| Buffering | Arc stroke drops to 40% opacity. No spinner — the ring is already circular. |

### Why not a bar

A straight bar can show one playhead. Showing two on a 350px-wide track means either
lying about scale (400ms would be sub-pixel) or breaking the timeline's own units. The
ring decouples the two: the arc keeps real track units, the inner ring re-scales drift to
its own axis. They can be honest at the same time because they are different geometries.

---

## 5. Screens

### Room — the hero

```
┌─────────────────────────────────────┐
│  ←    MIDNIGHT DRIVE           ⇪    │  header: display face, share
│       ROOM 4KJ2 · 3 LISTENING       │  label, code in `code` style
├─────────────────────────────────────┤
│  ┌───────────────────────────────┐  │
│  │                               │  │
│  │          video stage          │  │  16:9, radius 10, `panel` backing
│  │                               │  │
│  └───────────────────────────────┘  │
│                                     │
│  I'll Be Waiting                    │  title
│  Kabhi Jo Baadal Barse              │  body / boneDim
│                                     │
│                                     │
│  ╭───╮      ╭─────────╮      ╭───╮  │
│  │−15│     ╱     ●     ╲     │+15│  │  ← THE PHASE RING
│  ╰───╯    │   ╭─────╮   │    ╰───╯  │
│           │   │  ▶  │   │           │
│           │   ╰─────╯   │           │
│            ╲           ╱            │
│             ╰─────────╯             │
│          01:24       04:37          │
│              IN SYNC                │
│                                     │
│  ─────────────────────────────────  │
│  LISTENING                          │  label
│  ●  You              in sync        │  warm dot
│  ●  Aarav            +0.2s          │  cool dot
│  ○  Priya            offline 2m     │  hollow dot
│                                     │
│           Change track              │  host only, ghost
└─────────────────────────────────────┘
```

The member list repeats each listener's tick colour as a leading dot, so the ring and the
list are obviously the same information at two levels of detail.

### Home

Not a card grid. Two full-width **strips**, each with a 3px left edge in `room`, because
the choice here is binary and a grid would imply browsing that does not exist.

```
┌─────────────────────────────────────┐
│  SIGNED IN                          │
│  Devendra                Sign out   │
│                                     │
│                                     │
│  Start a room,                      │  display, 34/38
│  or step into one.                  │
│                                     │
│  Everyone in a room hears the same   │  body, boneDim, max 320
│  track at the same second. The      │
│  host runs the transport.           │
│                                     │
│                                     │
│  ┃ CREATE A ROOM                 →  │  panelHi strip, room edge
│  ┃ You run the transport            │
│                                     │
│  ┃ JOIN WITH A CODE              →  │
│  ┃ Six characters from a friend     │
└─────────────────────────────────────┘
```

### Join with a code

The code field is the whole screen. Six boxed characters in `code` style, 20px wide
tracking, auto-advancing, uppercase-only. A room code is something people read out loud
over a phone call, so it is set the way you would read it out: spaced, monospaced,
unambiguous.

```
┌─────────────────────────────────────┐
│  ←                                  │
│                                     │
│  Enter the code                     │  display
│                                     │
│   ┌──┐ ┌──┐ ┌──┐ ┌──┐ ┌──┐ ┌──┐    │
│   │ 4│ │ K│ │ J│ │ 2│ │  │ │  │    │  panelHi, radius 10
│   └──┘ └──┘ └──┘ └──┘ └──┘ └──┘    │  filled box gets `you` border
│                                     │
│  Ask the host — it is on their      │  body, boneDim
│  room screen, under the name.       │
│                                     │
│              [ JOIN ]               │
└─────────────────────────────────────┘
```

### Sign in / Sign up

One screen's worth of restraint. The wordmark at `wordmark` size with the width axis
pushed to 125 — the only place the app raises its voice typographically. Beneath it the
tagline in `label`: `SAME SONG · SAME SECOND`.

Fields are `panelHi` with a 1px `line` border that becomes `you` on focus. Label above,
never a placeholder doing double duty — a placeholder that vanishes on focus takes the
question away exactly when it is being answered.

### Create room

Name field, then a single line of consequence in `body`/`boneDim`:
`You will be the host. You control what plays and when.`
Then one primary button. No options nobody has asked for yet.

---

## 6. Components

| Component | File | Direction |
| --- | --- | --- |
| Phase Ring | `src/components/Player/PhaseRing.tsx` **(new)** | §4. Replaces `SyncTimeline` + `PlayerControls` as the transport. Built with `react-native-svg`. |
| `SyncTimeline` | existing | Retire. Its drift readout moves into the ring's status line. |
| `PlayerControls` | existing | Reduce to the two skip circles; centre control belongs to the ring. |
| `Button` | `ui/Button.tsx` | Primary fill becomes `you`, label `ink`. Secondary `panelHi` + `line`. Radius 10, min-height 52. Label stays `label` style. |
| `TextField` | `ui/TextField.tsx` | `panelHi`, 1px `line`, focus border `you`, label above in `label` style. Error text in `alert`. |
| `Banner` | `ui/Banner.tsx` | Left edge 3px `alert`, `panel` fill, body text. No icon — the edge is the icon. |
| `MemberList` | existing | Leading dot mirrors the ring tick: warm for you, cool for others, hollow `line` for offline. Right column shows drift or `offline 2m`. |
| `RoomHeader` | existing | Room name in `display`, code + listener count in `label`. The live indicator is the ring, so the header does not repeat it. |
| `YouTubeStage` | existing | `panel` backing, radius 10. Keep the tap-swallowing overlay. |
| `TrackPickerSheet` | existing | Sheet on `panel`, radius 18 top corners, one field, one button. |

---

## 7. Motion

Motion is used in three places and nowhere else.

| Moment | Behaviour |
| --- | --- |
| Tick movement | Drift changes ease over 400ms, `cubic-bezier(0.2, 0.8, 0.2, 1)`. Never linear — drift is physical, and linear reads mechanical. |
| Correction | Your tick travels home over 600ms while the status reads `CATCHING UP`. The seek is instant; the animation is the explanation. |
| On air | While playing, the outer arc's stroke opacity breathes 0.65 → 1 → 0.65 over 2.4s. Stops on pause. This is the only ambient motion in the app. |

Everything else — screen transitions, presses, sheets — uses the platform default. A
custom transition would be a fourth idea competing with the three that matter.

**Reduced motion.** With `AccessibilityInfo.isReduceMotionEnabled`, ticks jump instead of
easing and the breathing stops entirely. The information is in the position, not the
movement, so nothing is lost.

---

## 8. Copy

The interface talks about *the room*, never *the session*, *the socket*, or *the state*.
Buttons name what happens, and the name survives into the result: `Create a room` leads to
a room, `Pause for everyone` produces `Paused for everyone`.

| Situation | Copy |
| --- | --- |
| Home headline | Start a room, or step into one. |
| Empty room, host | Pick something to play. Everyone here will hear it from the same second. |
| Empty room, member | The host has not started anything yet. |
| One person in room | Nobody else is here yet. Send them the code. |
| Member tries transport | *(no message — the control is not shown)* |
| Bad code | No room with that code. Codes are six characters and expire when the host leaves. |
| Lost connection | Reconnecting. Playback will re-align on its own. |
| Host left | The host left. `{name}` is running the room now. |
| Room closed | The host ended this room. |
| Server unreachable | Cannot reach the server. Check that you are on the same network. |

Errors say what happened and what fixes it. They do not apologise, and they never say
"oops", "something went wrong", or "please try again later" — three phrases that give a
person nothing to act on.

---

## 9. Quality floor

- Touch targets 44pt minimum. The skip circles are 56px, the ring centre 92px.
- `accessibilityLabel` on every control, and the ring exposes its state as text:
  `"In sync. 1 minute 24 seconds of 4 minutes 37 seconds. Pause for everyone."`
- Text contrast: `bone` on `ink` is 14.8:1; `boneDim` on `ink` is 6.4:1; `boneFaint` is
  reserved for labels at 11px+ where it clears 4.5:1 on `panel`.
- Colour is never the only signal. Every ring state also has its status line, and every
  member dot has its drift text.
- Layouts survive 320px width and a 200% font scale — the ring shrinks to 240px and the
  skip circles wrap beneath it.

---

## 10. Build order

1. **Tokens.** Rewrite `src/theme.ts` with §2 and §3. Bundle the fonts.
2. **Primitives.** `Button`, `TextField`, `Banner`, `Screen` onto the new tokens. The app
   should look right before anything new is built.
3. **PhaseRing.** Add `react-native-svg`. Build it against fake drift values first, driven
   by a slider, so all five states can be seen without two devices.
4. **Room screen.** Swap `SyncTimeline` + `PlayerControls` for the ring; thin
   `PlayerControls` to the skip circles.
5. **The rest.** Home strips, the boxed code field, member dots.
6. **Copy pass.** Replace every string with §8, including the ones nobody sees until
   something breaks.

The first three steps are worth doing on their own even if the rest waits — new tokens on
old layouts is already most of the change, and step 3 is where the app stops looking like
a player and starts looking like an instrument.
