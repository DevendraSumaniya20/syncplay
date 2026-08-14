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
