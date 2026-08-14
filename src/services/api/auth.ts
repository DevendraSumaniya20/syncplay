import { api } from './client';
import type { Tokens, User } from '../../types/api';

interface AuthResponse {
  user: User;
  tokens: Tokens;
}

export async function register(
  name: string,
  email: string,
  password: string,
): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/api/v1/auth/register', {
    name,
    email,
    password,
  });
  return data;
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/api/v1/auth/login', { email, password });
  return data;
}

export async function logout(refreshToken: string): Promise<void> {
  await api.post('/api/v1/auth/logout', { refreshToken });
}

export async function me(): Promise<User> {
  const { data } = await api.get<{ user: User }>('/api/v1/auth/me');
  return data.user;
}
