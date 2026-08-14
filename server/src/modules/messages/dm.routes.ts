import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import * as controller from './dm.controller';

export const conversationRouter: Router = Router();

conversationRouter.use(requireAuth);

// Declared before /:conversationId so "unread" is not read as an id.
conversationRouter.get('/unread', controller.unreadCount);
conversationRouter.get('/', controller.conversations);
conversationRouter.get('/with/:userId', controller.open);

conversationRouter.get('/:conversationId/messages', controller.messages);
conversationRouter.post('/:conversationId/read', controller.markRead);
