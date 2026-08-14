import { z } from 'zod';
import { trackInputSchema } from '../playback/playback.schema';

export const createRequestSchema = z.object({
  roomId: z.string().uuid(),
  track: trackInputSchema,
});

export const resolveRequestSchema = z.object({
  roomId: z.string().uuid(),
  requestId: z.string().uuid(),
  /** Accepting plays the track now. Declining closes the request quietly. */
  accept: z.boolean(),
});

export type CreateRequestInput = z.infer<typeof createRequestSchema>;
