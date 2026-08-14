import { z } from 'zod';

export const sendRequestSchema = z.object({
  /** Optional note, so a request from a stranger can say who they are. */
  message: z.string().trim().max(200).optional(),
});

export const listRequestsSchema = z.object({
  direction: z.enum(['incoming', 'outgoing']).default('incoming'),
  status: z.enum(['pending', 'accepted', 'declined', 'cancelled']).default('pending'),
});
