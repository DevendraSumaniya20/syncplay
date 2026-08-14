import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { rateLimit } from '../../middleware/rateLimit';
import * as friendController from '../friends/friend.controller';
import * as userController from '../users/user.controller';
import { avatarUpload } from '../users/avatar.upload';
import * as controller from './follow.controller';

export const userRouter: Router = Router();
export const feedRouter: Router = Router();
export const friendRequestRouter: Router = Router();

userRouter.use(requireAuth);
feedRouter.use(requireAuth);
friendRequestRouter.use(requireAuth);

// Cheap to do and cheap to undo, which is exactly what makes these worth
// capping — a loop could otherwise write a row per millisecond.
const followLimiter = rateLimit({ scope: 'follow', limit: 60, windowSeconds: 60 });
const friendLimiter = rateLimit({ scope: 'friend-request', limit: 30, windowSeconds: 60 });
const avatarLimiter = rateLimit({ scope: 'avatar', limit: 10, windowSeconds: 300 });

/*
 * Everything under /me is declared before /:userId. Express matches in order,
 * so the reverse would make "me" a perfectly valid user id that happens to
 * exist for nobody.
 */
userRouter.get('/me', userController.me);
userRouter.patch('/me', userController.update);
userRouter.get('/me/following', controller.following);
userRouter.get('/me/followers', controller.followers);
userRouter.get('/me/friends', friendController.friends);
userRouter.get('/me/friend-requests', friendController.list);
userRouter.get('/me/friend-requests/count', friendController.pendingCount);

userRouter.post(
  '/me/avatar',
  avatarLimiter,
  avatarUpload.single('avatar'),
  userController.uploadAvatar,
);
userRouter.delete('/me/avatar', userController.deleteAvatar);

userRouter.get('/search', userController.search);

userRouter.get('/:userId', userController.profile);
userRouter.post('/:userId/follow', followLimiter, controller.follow);
userRouter.delete('/:userId/follow', followLimiter, controller.unfollow);
userRouter.post('/:userId/friend-request', friendLimiter, friendController.send);
userRouter.delete('/:userId/friend', friendController.unfriend);

// Answering a request addresses the request, not the person — the recipient
// has the id in their inbox and should not have to know who sent it.
friendRequestRouter.post('/:requestId/accept', friendLimiter, friendController.accept);
friendRequestRouter.post('/:requestId/decline', friendLimiter, friendController.decline);
friendRequestRouter.delete('/:requestId', friendLimiter, friendController.cancel);

feedRouter.get('/live', controller.liveFeed);
