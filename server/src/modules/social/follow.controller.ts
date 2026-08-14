import type { NextFunction, Request, Response } from 'express';
import { getUserId } from '../../middleware/auth';
import * as followService from './follow.service';

export async function follow(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await followService.follow(getUserId(req), req.params.userId as string);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function unfollow(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await followService.unfollow(getUserId(req), req.params.userId as string);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function profile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await followService.getProfile(getUserId(req), req.params.userId as string);
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

export async function following(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json({ users: await followService.listFollowing(getUserId(req)) });
  } catch (err) {
    next(err);
  }
}

export async function followers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json({ users: await followService.listFollowers(getUserId(req)) });
  } catch (err) {
    next(err);
  }
}

export async function liveFeed(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json({ rooms: await followService.listLiveFromFollowing(getUserId(req)) });
  } catch (err) {
    next(err);
  }
}
