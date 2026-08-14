import type { RequestStatus } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { getUserId } from '../../middleware/auth';
import * as requestService from './request.service';

const STATUSES: RequestStatus[] = ['pending', 'accepted', 'declined'];

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const roomId = req.params.roomId as string;
    const asked = String(req.query.status ?? 'pending') as RequestStatus;
    const status = STATUSES.includes(asked) ? asked : 'pending';

    const requests = await requestService.listRequests(roomId, getUserId(req), status);
    res.json({ requests });
  } catch (err) {
    next(err);
  }
}
