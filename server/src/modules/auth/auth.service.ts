import bcrypt from 'bcryptjs';
import type { User } from '@prisma/client';
import { prisma } from '../../database/prisma';
import { conflict, notFound, unauthorized } from '../../utils/errors';
import type { LoginInput, RegisterInput, UpdateProfileInput } from './auth.schema';
import { issueTokenPair, revokeAllForUser, type TokenPair } from './token.service';

const BCRYPT_ROUNDS = 12;

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function register(
  input: RegisterInput,
): Promise<{ user: PublicUser; tokens: TokenPair }> {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw conflict('Email is already registered');

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const user = await prisma.user.create({
    data: { name: input.name, email: input.email, passwordHash },
  });

  return { user: toPublicUser(user), tokens: await issueTokenPair(user.id) };
}

export async function login(input: LoginInput): Promise<{ user: PublicUser; tokens: TokenPair }> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });

  // Compare against a dummy hash when the user is missing so response time
  // does not reveal whether the email exists.
  const hash = user?.passwordHash ?? '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinv';
  const ok = await bcrypt.compare(input.password, hash);
  if (!user || !ok) throw unauthorized('Invalid email or password');

  return { user: toPublicUser(user), tokens: await issueTokenPair(user.id) };
}

export async function getProfile(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw notFound('User not found');
  return toPublicUser(user);
}

export async function updateProfile(
  userId: string,
  input: UpdateProfileInput,
): Promise<PublicUser> {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
    },
  });
  return toPublicUser(user);
}

export async function deleteAccount(userId: string): Promise<void> {
  await prisma.user.delete({ where: { id: userId } });
  await revokeAllForUser(userId);
}
