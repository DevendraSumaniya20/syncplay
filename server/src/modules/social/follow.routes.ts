import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { rateLimit } from '../../middleware/rateLimit';
import * as controller from './follow.controller';

export const userRouter: Router = Router();
export const feedRouter: Router = Router();

userRouter.use(requireAuth);
feedRouter.use(requireAuth);

// Following is cheap to do and cheap to undo, which is exactly what makes it
// worth capping — a loop could otherwise write a row per millisecond.
const followLimiter = rateLimit({ scope: 'follow', limit: 60, windowSeconds: 60 });

userRouter.get('/me/following', controller.following);
userRouter.get('/me/followers', controller.followers);

userRouter.get('/:userId', controller.profile);
userRouter.post('/:userId/follow', followLimiter, controller.follow);
userRouter.delete('/:userId/follow', followLimiter, controller.unfollow);

feedRouter.get('/live', controller.liveFeed);
