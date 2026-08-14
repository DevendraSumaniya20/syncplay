import type { NextFunction, Request, Response } from 'express';
import { getUserId } from '../../middleware/auth';
import * as dmService from './dm.service';
import { listDirectMessagesSchema } from './dm.schema';

export async function conversations(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json({ conversations: await dmService.listConversations(getUserId(req)) });
  } catch (err) {
    next(err);
  }
}

/** Opens the thread with one person, creating it if this is the first message. */
export async function open(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const conversation = await dmService.openConversation(
      getUserId(req),
      req.params.userId as string,
    );
    res.json({ conversation });
  } catch (err) {
    next(err);
  }
}

export async function messages(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { before, limit } = listDirectMessagesSchema.parse(req.query);
    const page = await dmService.listMessages(req.params.conversationId as string, getUserId(req), {
      before,
      limit,
    });
    res.json(page);
  } catch (err) {
    next(err);
  }
}

export async function markRead(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await dmService.markRead(req.params.conversationId as string, getUserId(req));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function unreadCount(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json({ unread: await dmService.countUnread(getUserId(req)) });
  } catch (err) {
    next(err);
  }
}
