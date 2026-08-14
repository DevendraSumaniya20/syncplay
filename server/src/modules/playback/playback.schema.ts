import { z } from 'zod';

/** Seconds into a track. Rejects NaN/Infinity, which would poison every client's clock math. */
const positionSchema = z
  .number()
  .finite()
  .min(0)
  .max(24 * 60 * 60);

export const trackInputSchema = z.object({
  source: z.enum(['youtube', 'spotify', 'other']),
  externalId: z.string().trim().min(1).max(128),
  title: z.string().trim().min(1).max(300),
  artist: z.string().trim().max(300).optional(),
  artworkUrl: z.string().url().max(2048).optional(),
  duration: positionSchema.optional(),
});

export const playSchema = z.object({
  roomId: z.string().uuid(),
  position: positionSchema.optional(),
});

export const pauseSchema = playSchema;

export const seekSchema = z.object({
  roomId: z.string().uuid(),
  position: positionSchema,
});

/**
 * Reported by the host once its player has actually loaded the video. The
 * length is not known at change-track time — querying the player then returns
 * the *previous* video's duration.
 */
export const reportDurationSchema = z.object({
  roomId: z.string().uuid(),
  trackId: z.string().uuid(),
  duration: positionSchema,
});

export const changeTrackSchema = z.object({
  roomId: z.string().uuid(),
  track: trackInputSchema,
  /** Start playing immediately after the switch. */
  autoplay: z.boolean().default(true),
});

/** REST body for POST /rooms/:roomId/track — track fields inline, plus autoplay. */
export const setTrackSchema = trackInputSchema.extend({
  autoplay: z.boolean().default(true),
});

export type TrackInput = z.infer<typeof trackInputSchema>;
