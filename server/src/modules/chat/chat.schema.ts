import { z } from 'zod';

/**
 * 500 characters is not a technical limit, it is a social one: it keeps one
 * person from posting a novel into everyone else's scrollback while they are
 * trying to listen.
 */
export const sendMessageSchema = z.object({
  roomId: z.string().uuid(),
  body: z.string().trim().min(1, 'Say something first').max(500, 'That is too long for chat'),
  kind: z.enum(['text', 'reaction']).default('text'),
  /**
   * Where the track was when this was sent. The client knows its own position
   * to the millisecond; the server would only be guessing.
   */
  atPosition: z.number().min(0).max(86_400).optional(),
});

export const typingSchema = z.object({
  roomId: z.string().uuid(),
});

export const listMessagesSchema = z.object({
  /** Cursor: return messages older than this id. Absent means the newest page. */
  before: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type SendMessageInput = z.infer<typeof sendMessageSchema>;
