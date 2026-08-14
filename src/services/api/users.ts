import { API_URL } from '../../config';
import { api } from './client';
import type { PickedImage } from '../imagePicker';
import type {
  FriendRequest,
  FriendSummary,
  Profile,
  Self,
  UserSearchResult,
} from '../../types/api';

/**
 * Avatars come back as a server-relative path so the record does not go stale
 * when the host changes — which it does on every network for a dev build. The
 * app is the thing that knows which server it is talking to, so the app is
 * where the two are joined.
 */
export function avatarSource(avatarUrl: string | null): { uri: string } | undefined {
  if (!avatarUrl) return undefined;
  if (/^https?:\/\//.test(avatarUrl)) return { uri: avatarUrl };
  return { uri: `${API_URL}${avatarUrl}` };
}

export async function getSelf(): Promise<Self> {
  const { data } = await api.get<{ user: Self }>('/api/v1/users/me');
  return data.user;
}

export async function getProfile(userId: string): Promise<Profile> {
  const { data } = await api.get<{ user: Profile }>(`/api/v1/users/${userId}`);
  return data.user;
}

export async function updateProfile(input: { name?: string; bio?: string | null }): Promise<Self> {
  const { data } = await api.patch<{ user: Self }>('/api/v1/users/me', input);
  return data.user;
}

export async function searchUsers(query: string): Promise<UserSearchResult[]> {
  const { data } = await api.get<{ users: UserSearchResult[] }>('/api/v1/users/search', {
    params: { q: query },
  });
  return data.users;
}

/**
 * Multipart, with the content-type left for the runtime to set. Setting it by
 * hand omits the boundary, and a multipart body without a boundary is one the
 * server cannot parse.
 */
export async function uploadAvatar(image: PickedImage): Promise<Self> {
  const form = new FormData();
  form.append('avatar', {
    uri: image.uri,
    name: image.name,
    type: image.type,
  } as unknown as Blob);

  const { data } = await api.post<{ user: Self }>('/api/v1/users/me/avatar', form, {
    headers: { 'content-type': 'multipart/form-data' },
    // A photo over a phone connection needs longer than a JSON call.
    timeout: 60_000,
  });
  return data.user;
}

export async function removeAvatar(): Promise<Self> {
  const { data } = await api.delete<{ user: Self }>('/api/v1/users/me/avatar');
  return data.user;
}

// ---- follows ---------------------------------------------------------------

export async function follow(userId: string): Promise<void> {
  await api.post(`/api/v1/users/${userId}/follow`);
}

export async function unfollow(userId: string): Promise<void> {
  await api.delete(`/api/v1/users/${userId}/follow`);
}

// ---- friends ---------------------------------------------------------------

export async function sendFriendRequest(
  userId: string,
  message?: string,
): Promise<{ autoAccepted: boolean }> {
  const { data } = await api.post<{ autoAccepted: boolean }>(
    `/api/v1/users/${userId}/friend-request`,
    message ? { message } : {},
  );
  return data;
}

export async function listFriendRequests(
  direction: 'incoming' | 'outgoing' = 'incoming',
): Promise<FriendRequest[]> {
  const { data } = await api.get<{ requests: FriendRequest[] }>(
    '/api/v1/users/me/friend-requests',
    { params: { direction } },
  );
  return data.requests;
}

export async function countFriendRequests(): Promise<number> {
  const { data } = await api.get<{ pending: number }>('/api/v1/users/me/friend-requests/count');
  return data.pending;
}

export async function acceptFriendRequest(requestId: string): Promise<void> {
  await api.post(`/api/v1/friend-requests/${requestId}/accept`);
}

export async function declineFriendRequest(requestId: string): Promise<void> {
  await api.post(`/api/v1/friend-requests/${requestId}/decline`);
}

export async function cancelFriendRequest(requestId: string): Promise<void> {
  await api.delete(`/api/v1/friend-requests/${requestId}`);
}

export async function listFriends(): Promise<FriendSummary[]> {
  const { data } = await api.get<{ friends: FriendSummary[] }>('/api/v1/users/me/friends');
  return data.friends;
}

export async function unfriend(userId: string): Promise<void> {
  await api.delete(`/api/v1/users/${userId}/friend`);
}
