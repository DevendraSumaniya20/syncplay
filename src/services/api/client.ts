import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { API_URL } from '../../config';
import { clearTokens, loadTokens, saveTokens } from '../storage';
import type { Tokens } from '../../types/api';

export const api: AxiosInstance = axios.create({
  baseURL: API_URL,
  timeout: 15_000,
  headers: { 'content-type': 'application/json' },
});

let accessToken: string | null = null;
let refreshToken: string | null = null;
let onSessionLost: (() => void) | null = null;

export function setTokens(tokens: Tokens | null): void {
  accessToken = tokens?.accessToken ?? null;
  refreshToken = tokens?.refreshToken ?? null;
}

export function getAccessToken(): string | null {
  return accessToken;
}

/** Called when refreshing fails — the app should drop back to sign-in. */
export function setSessionLostHandler(handler: () => void): void {
  onSessionLost = handler;
}

export async function restoreSession(): Promise<Tokens | null> {
  const tokens = await loadTokens();
  setTokens(tokens);
  return tokens;
}

api.interceptors.request.use(config => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

/**
 * A refresh in flight is shared: if three requests expire at once, they queue
 * on one refresh rather than racing. Racing matters here because the server
 * rotates refresh tokens and treats a reused one as theft — parallel refreshes
 * would revoke the user's whole session.
 */
let refreshInFlight: Promise<Tokens> | null = null;

async function refreshSession(): Promise<Tokens> {
  if (!refreshToken) throw new Error('No refresh token');

  refreshInFlight ??= axios
    .post<{ tokens: Tokens }>(`${API_URL}/api/v1/auth/refresh`, { refreshToken })
    .then(async response => {
      const tokens = response.data.tokens;
      setTokens(tokens);
      await saveTokens(tokens);
      return tokens;
    })
    .finally(() => {
      refreshInFlight = null;
    });

  return refreshInFlight;
}

interface RetriableRequest extends InternalAxiosRequestConfig {
  _retried?: boolean;
}

api.interceptors.response.use(
  response => response,
  async (error: AxiosError) => {
    const request = error.config as RetriableRequest | undefined;
    const isAuthRoute = request?.url?.includes('/auth/');

    if (error.response?.status !== 401 || !request || request._retried || isAuthRoute) {
      throw error;
    }

    request._retried = true;
    try {
      const tokens = await refreshSession();
      request.headers.Authorization = `Bearer ${tokens.accessToken}`;
      return api.request(request);
    } catch (refreshError) {
      await clearTokens();
      setTokens(null);
      onSessionLost?.();
      throw refreshError;
    }
  },
);

/** Turns an axios failure into the message the server actually sent. */
export function errorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: { message?: string } } | undefined;
    if (data?.error?.message) return data.error.message;
    if (err.code === 'ECONNABORTED') return 'The server took too long to respond';
    if (!err.response) return 'Cannot reach the server';
  }
  return fallback;
}
