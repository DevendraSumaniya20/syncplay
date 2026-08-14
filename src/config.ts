import { NativeModules, Platform } from 'react-native';

/** The port the SyncPlay server listens on (see server/.env). */
const SERVER_PORT = 4000;

/**
 * Set this to pin the API to one address — your machine's LAN IP
 * (e.g. 'http://192.168.1.11:4000') or the deployed URL for a release build.
 * Leave null in development: the host is derived from Metro (see below).
 */
const API_URL_OVERRIDE: string | null = null;

/**
 * The machine serving the JS bundle is the machine running the server, so the
 * bundle URL already holds the address a physical device can actually route to.
 *
 * Hardcoding 'localhost' works only on the iOS simulator — on a real phone
 * loopback is the phone itself, so every request dies before it leaves the
 * device. Reading Metro's host instead means a device on the same Wi-Fi
 * connects with no edit here, and keeps working when DHCP hands out a new IP.
 *
 * An Android device on USB is the one case that needs a hand: the CLI tunnels
 * Metro with `adb reverse tcp:8081`, so the bundle URL says 'localhost' and the
 * API host follows it there. Tunnel the API port too — `npm run android:device`
 * does both — and localhost becomes the right answer rather than a dead end.
 */
function hostFromBundleUrl(): string | null {
  // Constants moved behind getConstants() under the new architecture; the flat
  // property is still there on the old one.
  const source = NativeModules.SourceCode;
  const scriptURL: string | undefined = source?.getConstants?.().scriptURL ?? source?.scriptURL;
  if (!scriptURL) return null;

  // A release build loads from disk (file://), which names no host.
  const match = /^https?:\/\/([^/:]+)(?::\d+)?/.exec(scriptURL);
  return match ? match[1] : null;
}

/**
 * Android emulators reach the host machine through 10.0.2.2, not localhost.
 * Only used when the bundle URL tells us nothing.
 */
const FALLBACK_HOST = Platform.select({
  android: '10.0.2.2',
  default: 'localhost',
}) as string;

export const API_URL =
  API_URL_OVERRIDE ?? `http://${hostFromBundleUrl() ?? FALLBACK_HOST}:${SERVER_PORT}`;

/** How often a joined client tells the server it is still present. */
export const HEARTBEAT_INTERVAL_MS = 20_000;

/** Playback correction thresholds, in seconds (PRD §10). */
export const SYNC = {
  /** Below this, the difference is inaudible — leave the player alone. */
  deadband: 0.3,
  /** Above this, jump. */
  hardSeek: 1.0,
  /** How often the client compares itself against the room clock. */
  checkIntervalMs: 1_000,
} as const;
