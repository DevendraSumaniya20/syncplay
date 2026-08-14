import { Platform } from 'react-native';

/**
 * Late-night studio: graphite panels, bone type, one vivid hue.
 *
 * Amber is the "on air" lamp — it appears only where something is genuinely
 * live (playing, host, in sync). Reserving a single accent for liveness means
 * the eye learns it in one glance, and nothing else has to compete.
 */
export const color = {
  ink: '#0E1114',
  panel: '#161B20',
  panelRaised: '#1E252C',
  line: '#2A333B',

  bone: '#E9E4DA',
  boneDim: '#9AA3AB',
  boneFaint: '#5D666E',

  amber: '#FF9E2C',
  amberDim: '#8A5717',
  rust: '#C4553B',
} as const;

/** Timecodes, room codes and labels are mono — this is an app about clocks. */
export const font = {
  mono: Platform.select({ ios: 'Menlo', default: 'monospace' }) as string,
  sans: Platform.select({ ios: 'System', default: 'sans-serif' }) as string,
  sansMedium: Platform.select({ ios: 'System', default: 'sans-serif-medium' }) as string,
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

/** Section labels: mono, uppercase, widely tracked — studio panel lettering. */
export const label = {
  fontFamily: font.mono,
  fontSize: 11,
  letterSpacing: 1.6,
  color: color.boneFaint,
  textTransform: 'uppercase',
} as const;
