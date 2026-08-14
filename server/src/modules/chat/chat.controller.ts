import type { NextFunction, Request, Response } from 'express';
import { getUserId } from '../../middleware/auth';
import * as chatService from './chat.service';
import { listMessagesSchema } from './chat.schema';

/**
 * Scrollback. Live messages arrive over the socket; history is a page fetch,
 * and mixing the two transports would mean replaying a room's whole chat
 * through the socket every time someone opened the sheet.
 */
export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const roomId = req.params.roomId as string;
    const { before, limit } = listMessagesSchema.parse(req.query);

    const page = await chatService.listMessages(roomId, getUserId(req), { before, limit });
    res.json(page);
  } catch (err) {
    next(err);
  }
}
