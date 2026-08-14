import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Tokens } from '../types/api';

/**
 * AsyncStorage is not encrypted. It is fine for a room-sharing MVP, but before
 * this app handles anything sensitive, tokens belong in Keychain/Keystore
 * (react-native-keychain).
 */
const TOKENS_KEY = 'syncplay.tokens';

export async function saveTokens(tokens: Tokens): Promise<void> {
  await AsyncStorage.setItem(TOKENS_KEY, JSON.stringify(tokens));
}

export async function loadTokens(): Promise<Tokens | null> {
  const raw = await AsyncStorage.getItem(TOKENS_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Tokens;
  } catch {
    return null;
  }
}

export async function clearTokens(): Promise<void> {
  await AsyncStorage.removeItem(TOKENS_KEY);
}

/** A room this device has been in. Kept on the device — the API has no history. */
export interface RecentRoom {
  code: string;
  name: string;
  /** ISO timestamp of the last time this device joined. */
  visitedAt: string;
}

const RECENT_KEY = 'syncplay.recentRooms';
const RECENT_LIMIT = 12;

export async function loadRecentRooms(): Promise<RecentRoom[]> {
  const raw = await AsyncStorage.getItem(RECENT_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as RecentRoom[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Records a visit, most recent first. A room revisited moves to the top rather
 * than appearing twice — the list answers "where was I?", and the same room
 * three times over is not three answers.
 */
export async function rememberRoom(room: { code: string; name: string }): Promise<void> {
  const existing = await loadRecentRooms();
  const next: RecentRoom[] = [
    { code: room.code, name: room.name, visitedAt: new Date().toISOString() },
    ...existing.filter(r => r.code !== room.code),
  ].slice(0, RECENT_LIMIT);

  await AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next));
}

export async function clearRecentRooms(): Promise<void> {
  await AsyncStorage.removeItem(RECENT_KEY);
}
