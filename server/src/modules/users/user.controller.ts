import type { NextFunction, Request, Response } from 'express';
import { getUserId } from '../../middleware/auth';
import { badRequest } from '../../utils/errors';
import * as userService from './user.service';
import { searchUsersSchema, updateProfileSchema } from './user.schema';

export async function me(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json({ user: await userService.getSelf(getUserId(req)) });
  } catch (err) {
    next(err);
  }
}

export async function profile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await userService.getProfile(getUserId(req), req.params.userId as string);
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = updateProfileSchema.parse(req.body);
    res.json({ user: await userService.updateProfile(getUserId(req), input) });
  } catch (err) {
    next(err);
  }
}

export async function uploadAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.file) throw badRequest('Attach an image as the "avatar" field');
    res.json({ user: await userService.setAvatar(getUserId(req), req.file.filename) });
  } catch (err) {
    next(err);
  }
}

export async function deleteAvatar(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json({ user: await userService.removeAvatar(getUserId(req)) });
  } catch (err) {
    next(err);
  }
}

export async function search(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { q, limit } = searchUsersSchema.parse(req.query);
    const users = await userService.searchUsers(getUserId(req), q, limit);
    res.json({ users });
  } catch (err) {
    next(err);
  }
}
