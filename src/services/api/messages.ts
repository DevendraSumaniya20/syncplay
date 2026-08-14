import { api } from './client';
import { request } from '../socket/socket';
import type { Conversation, DirectMessage } from '../../types/api';

export async function listConversations(): Promise<Conversation[]> {
  const { data } = await api.get<{ conversations: Conversation[] }>('/api/v1/conversations');
  return data.conversations;
}

export async function countUnread(): Promise<number> {
  const { data } = await api.get<{ unread: number }>('/api/v1/conversations/unread');
  return data.unread;
}

/** Finds the thread with one person, opening it if this is the first message. */
export async function openConversation(
  userId: string,
): Promise<{ id: string; user: { id: string; name: string; avatarUrl: string | null } }> {
  const { data } = await api.get<{
    conversation: { id: string; user: { id: string; name: string; avatarUrl: string | null } };
  }>(`/api/v1/conversations/with/${userId}`);
  return data.conversation;
}

export interface MessagePage {
  messages: DirectMessage[];
  nextCursor: string | null;
}

export async function listMessages(
  conversationId: string,
  before?: string,
): Promise<MessagePage> {
  const { data } = await api.get<MessagePage>(
    `/api/v1/conversations/${conversationId}/messages`,
    { params: { ...(before ? { before } : {}), limit: 30 } },
  );
  return data;
}

export async function markRead(conversationId: string): Promise<void> {
  await api.post(`/api/v1/conversations/${conversationId}/read`);
}

/**
 * Sending goes over the socket, not REST.
 *
 * The same connection then delivers it back to both people, so there is one
 * path a message can arrive by and one place to reconcile an optimistic bubble
 * against the stored copy.
 */
export function sendMessage(toUserId: string, body: string): Promise<DirectMessage> {
  return request<DirectMessage>('dm:send', { toUserId, body });
}

export function sendTyping(toUserId: string): void {
  // Fire and forget: a dropped indicator costs nothing.
  import('../socket/socket').then(({ getSocket }) => {
    getSocket()?.emit('dm:typing', { toUserId });
  });
}
