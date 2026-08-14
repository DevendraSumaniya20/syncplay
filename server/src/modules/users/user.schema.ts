import { z } from 'zod';

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(1, 'A name cannot be empty').max(60).optional(),
    bio: z.string().trim().max(200).nullable().optional(),
  })
  // Without this an empty PATCH would report success while changing nothing,
  // which reads to the caller as "saved".
  .refine(input => input.name !== undefined || input.bio !== undefined, {
    message: 'Send a name or a bio to change',
  });

export const searchUsersSchema = z.object({
  q: z.string().trim().min(2, 'Search for at least two characters').max(60),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
