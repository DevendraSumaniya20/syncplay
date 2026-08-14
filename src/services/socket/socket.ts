import { io, type Socket } from 'socket.io-client';
import { API_URL } from '../../config';
import type { RoomState, SocketAck } from '../../types/api';

/**
 * One socket for the whole app. Room screens come and go; the connection and
 * the clock estimate should not have to be rebuilt each time.
 */
let socket: Socket | null = null;

/**
 * Milliseconds to add to the device clock to get server time.
 *
 * This is the piece the PRD's formula assumes away. Phone clocks drift by
 * seconds, so `Date.now()` on two devices is not the same instant. Without
 * this correction every listener would start off by exactly their own drift.
 */
let clockOffsetMs = 0;
let lastRoundTripMs = Number.POSITIVE_INFINITY;

export function getSocket(): Socket | null {
  return socket;
}

export function connectSocket(accessToken: string): Socket {
  if (socket?.connected) return socket;

  socket?.disconnect();
  socket = io(API_URL, {
    auth: { token: accessToken },
    transports: ['websocket'],
    reconnection: true,
    reconnectionDelay: 500,
    reconnectionDelayMax: 5_000,
    timeout: 10_000,
  });

  socket.on('connect', () => {
    void measureClockOffset();
  });

  return socket;
}

export function disconnectSocket(): void {
  socket?.disconnect();
  socket = null;
  clockOffsetMs = 0;
  lastRoundTripMs = Number.POSITIVE_INFINITY;
}

/**
 * NTP-style single-sample estimate: assume the request and response legs take
 * the same time, so the server's clock at the midpoint of the round trip is
 * `serverTime`. Keeps the best (lowest-latency) sample, since a slow sample
 * carries more asymmetry error than a fast one.
 */
export async function measureClockOffset(): Promise<number> {
  const active = socket;
  if (!active?.connected) return clockOffsetMs;

  const sentAt = Date.now();

  const serverTime = await new Promise<number | null>(resolve => {
    const timer = setTimeout(() => resolve(null), 3_000);
    active.emit('time:ping', sentAt, (pong: { serverTime: number }) => {
      clearTimeout(timer);
      resolve(pong?.serverTime ?? null);
    });
  });

  if (serverTime === null) return clockOffsetMs;

  const receivedAt = Date.now();
  const roundTrip = receivedAt - sentAt;

  if (roundTrip <= lastRoundTripMs) {
    clockOffsetMs = serverTime + roundTrip / 2 - receivedAt;
    lastRoundTripMs = roundTrip;
  }

  return clockOffsetMs;
}

/** Re-samples periodically so a long session does not inherit one bad reading. */
export function startClockSync(): () => void {
  const timer = setInterval(() => {
    // Let the estimate re-open to fresh samples; networks change.
    lastRoundTripMs *= 1.5;
    void measureClockOffset();
  }, 30_000);
  return () => clearInterval(timer);
}

/** Server time as this device best understands it. */
export function serverNow(): number {
  return Date.now() + clockOffsetMs;
}

export function getClockOffsetMs(): number {
  return clockOffsetMs;
}

/** Emit with an acknowledgement, unwrapping the server's {ok, data|error} envelope. */
export function request<T>(event: string, payload: unknown, timeoutMs = 8_000): Promise<T> {
  const active = socket;
  if (!active) return Promise.reject(new Error('Not connected'));

  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The server did not respond')), timeoutMs);
    active.emit(event, payload, (response: SocketAck<T>) => {
      clearTimeout(timer);
      if (response?.ok) resolve(response.data);
      else reject(new Error(response?.error?.message ?? 'Request failed'));
    });
  });
}

export const joinRoom = (code: string): Promise<RoomState> => request<RoomState>('room:join', { code });

export const requestSync = (roomId: string): Promise<RoomState> =>
  request<RoomState>('room:sync-request', { roomId });

export const leaveRoom = (roomId: string): Promise<{ ok: true }> =>
  request<{ ok: true }>('room:leave', { roomId });
