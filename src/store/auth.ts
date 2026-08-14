import { create } from 'zustand';
import * as authApi from '../services/api/auth';
import { getAccessToken, restoreSession, setTokens } from '../services/api/client';
import { connectSocket, disconnectSocket } from '../services/socket/socket';
import { clearTokens, loadTokens, saveTokens } from '../services/storage';
import type { Tokens, User } from '../types/api';

interface AuthState {
  user: User | null;
  tokens: Tokens | null;
  /** True until the stored session has been checked — gates the first render. */
  isRestoring: boolean;

  restore: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  reauthenticateSocket: () => Promise<void>;
  clearSession: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  tokens: null,
  isRestoring: true,

  restore: async () => {
    try {
      const tokens = await restoreSession();
      if (!tokens) {
        set({ isRestoring: false });
        return;
      }
      // Validate the stored token before trusting it — it may have expired
      // while the app was closed. A 401 here refreshes via the interceptor.
      const user = await authApi.me();
      connectSocket(tokens.accessToken);
      set({ user, tokens, isRestoring: false });
    } catch {
      await clearTokens();
      setTokens(null);
      set({ user: null, tokens: null, isRestoring: false });
    }
  },

  signIn: async (email, password) => {
    const { user, tokens } = await authApi.login(email, password);
    setTokens(tokens);
    await saveTokens(tokens);
    connectSocket(tokens.accessToken);
    set({ user, tokens });
  },

  signUp: async (name, email, password) => {
    const { user, tokens } = await authApi.register(name, email, password);
    setTokens(tokens);
    await saveTokens(tokens);
    connectSocket(tokens.accessToken);
    set({ user, tokens });
  },

  signOut: async () => {
    const tokens = get().tokens;
    try {
      if (tokens) await authApi.logout(tokens.refreshToken);
    } catch {
      // Signing out locally matters more than the server acknowledging it.
    }
    disconnectSocket();
    await clearTokens();
    setTokens(null);
    set({ user: null, tokens: null });
  },

  /**
   * The server rejected a socket event because the access token behind the
   * connection expired. Refreshing through the API rotates the token, then the
   * socket is reopened with it — a socket must never outlive its token.
   */
  reauthenticateSocket: async () => {
    try {
      await authApi.me();
      const accessToken = getAccessToken();
      if (!accessToken) throw new Error('No access token after refresh');

      const tokens = await loadTokens();
      if (tokens) set({ tokens });

      disconnectSocket();
      connectSocket(accessToken);
    } catch {
      // Refresh failed — the session is genuinely over.
      get().clearSession();
    }
  },

  clearSession: () => {
    disconnectSocket();
    set({ user: null, tokens: null });
  },
}));
