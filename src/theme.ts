import { Platform } from 'react-native';

/**
 * Dusk, and two temperatures.
 *
 * The ground is a deep blue-violet rather than black. Black is a background;
 * dusk is a time of day, and this is an app people open at night to listen with
 * someone whose sky is a different colour. It also gives the accents somewhere
 * to sit — they read as lights in a room rather than stickers on a void.
 *
 * `you` and `room` are not a palette, they are a legend. Warm always means this
 * device. Cool always means the shared clock everyone is following. That is why
 * being in sync is legible without reading: your warm mark lands on the room's
 * cool one and the eye sees a single dot. Falling behind separates the
 * temperatures.
 *
 * Because the two accents carry that meaning, nothing else in the app takes a
 * hue. `alert` is the one exception, and only where the app has stopped talking
 * about sync entirely.
 */
export const color = {
  ink: '#0F1222',
  panel: '#171B33',
  panelRaised: '#1F2440',
  line: '#2C3357',

  bone: '#ECEAF2',
  boneDim: '#9A9CB8',
  boneFaint: '#5C608A',

  /** This device. */
  you: '#FFA46B',
  /** The room, and the clock it follows. */
  room: '#7BE0D6',

  /** Errors only. Never decorative. */
  alert: '#E2604F',
} as const;

/**
 * Three roles.
 *
 * `data` is monospaced because this is an app about the second: a timecode
 * whose digits change width jitters once a second, which is intolerable when
 * the number is the whole point. `display` is reserved for the wordmark and
 * room names so it stays a gesture rather than a texture.
 *
 * The families below are the platform faces. Swapping in Bricolage Grotesque,
 * Inter and IBM Plex Mono is a matter of dropping the .ttf files into
 * assets/fonts, adding them to react-native.config.js, and changing these three
 * values — every screen reads them from here.
 */
export const font = {
  display: Platform.select({ ios: 'System', default: 'sans-serif-medium' }) as string,
  body: Platform.select({ ios: 'System', default: 'sans-serif' }) as string,
  data: Platform.select({ ios: 'Menlo', default: 'monospace' }) as string,
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radius = {
  sm: 4,
  md: 10,
  lg: 18,
  pill: 999,
} as const;

/**
 * The type scale. Sizes and tracking are fixed here rather than per screen, so
 * a heading is the same heading everywhere without anyone having to remember
 * what 26/-0.6 was.
 */
export const type = {
  /** The wordmark. Once, on the auth screens. */
  wordmark: {
    fontFamily: font.display,
    fontSize: 40,
    lineHeight: 44,
    fontWeight: '700',
    letterSpacing: -1.5,
  },
  display: {
    fontFamily: font.display,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '700',
    letterSpacing: -1,
  },
  title: {
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '600',
    letterSpacing: -0.4,
  },
  body: {
    fontFamily: font.body,
    fontSize: 15,
    lineHeight: 22,
  },
  /** Section labels and buttons: widely tracked, uppercase, studio lettering. */
  label: {
    fontFamily: font.data,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  /** Room codes. Tracked wide enough to read aloud down a phone line. */
  code: {
    fontFamily: font.data,
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '600',
    letterSpacing: 4,
  },
  timecode: {
    fontFamily: font.data,
    fontSize: 13,
    lineHeight: 16,
    letterSpacing: 1,
  },
  /** The big time inside the ring. */
  readout: {
    fontFamily: font.data,
    fontSize: 26,
    lineHeight: 30,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
} as const;

/** Section labels, kept as a style object for spread into StyleSheet entries. */
export const label = {
  ...type.label,
  color: color.boneFaint,
} as const;

/**
 * Motion is used in three places and nowhere else. Drift is physical, so it
 * eases; a linear correction reads mechanical and makes a seek look like a bug.
 */
export const motion = {
  /** Drift ticks settling to a new position. */
  driftMs: 400,
  /** A correction travelling home, slow enough to be seen and understood. */
  correctionMs: 600,
  /** One breath of the on-air pulse. */
  breathMs: 2_400,
} as const;
