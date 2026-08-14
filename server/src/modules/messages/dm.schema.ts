import { z } from 'zod';

/**
 * 2000 characters, against room chat's 500.
 *
 * A room message competes with a track for attention and everyone in the room
 * has to scroll past it. A direct message is read by one person who chose to
 * open the thread, so the same restraint would just be an obstacle.
 */
export const sendDirectMessageSchema = z.object({
  toUserId: z.string().uuid(),
  body: z.string().trim().min(1, 'Say something first').max(2000, 'That message is too long'),
});

export const listDirectMessagesSchema = z.object({
  /** Cursor: messages older than this id. Absent means the newest page. */
  before: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const typingSchema = z.object({
  toUserId: z.string().uuid(),
});
