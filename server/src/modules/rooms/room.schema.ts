import { z } from 'zod';

export const createRoomSchema = z.object({
  name: z.string().trim().min(1).max(60),
  isPrivate: z.boolean().default(true),
  maxUsers: z.coerce.number().int().min(2).max(50).default(10),
});

export const joinRoomSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{6}$/, 'Room code must be 6 letters or digits'),
});

export const transferHostSchema = z.object({
  userId: z.string().uuid(),
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type JoinRoomInput = z.infer<typeof joinRoomSchema>;
