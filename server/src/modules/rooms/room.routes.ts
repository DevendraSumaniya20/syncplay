import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { rateLimit } from '../../middleware/rateLimit';
import { validateBody } from '../../middleware/validate';
import * as chatController from '../chat/chat.controller';
import * as playbackController from '../playback/playback.controller';
import { setTrackSchema } from '../playback/playback.schema';
import * as requestController from '../requests/request.controller';
import * as controller from './room.controller';
import { createRoomSchema, joinRoomSchema, transferHostSchema } from './room.schema';

export const roomRouter: Router = Router();

roomRouter.use(requireAuth);

// Room creation and code guessing are the two abusable paths (PRD §27).
const createLimiter = rateLimit({ scope: 'room-create', limit: 10, windowSeconds: 60 });
const joinLimiter = rateLimit({ scope: 'room-join', limit: 20, windowSeconds: 60 });

roomRouter.post('/', createLimiter, validateBody(createRoomSchema), controller.create);
roomRouter.post('/join', joinLimiter, validateBody(joinRoomSchema), controller.join);

roomRouter.get('/:roomId', controller.getOne);
roomRouter.delete('/:roomId', controller.end);

roomRouter.get('/:roomId/members', controller.members);
roomRouter.delete('/:roomId/members/:userId', controller.kick);
roomRouter.post(
  '/:roomId/transfer-host',
  validateBody(transferHostSchema),
  controller.transferHost,
);

roomRouter.get('/:roomId/messages', chatController.list);
roomRouter.get('/:roomId/requests', requestController.list);

roomRouter.get('/:roomId/track', playbackController.getTrack);
roomRouter.post(
  '/:roomId/track',
  validateBody(setTrackSchema),
  playbackController.setTrack,
);
