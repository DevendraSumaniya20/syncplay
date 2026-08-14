import type { NextFunction, Request, Response } from 'express';
import { getUserId } from '../../middleware/auth';
import { userChannel } from '../../sockets/socket.events';
import { getIO } from '../../sockets/socket.server';
import { logger } from '../../utils/logger';
import * as friendService from './friend.service';
import { listRequestsSchema, sendRequestSchema } from './friend.schema';

/**
 * Notifications are best-effort. A friend request that is saved but not
 * delivered live is a request the recipient sees next time they open the app;
 * one that fails to save is a request that never happened. Only the second is
 * worth failing the call for.
 */
function notify(userId: string, event: 'friend:request' | 'friend:accepted', payload: unknown): void {
  try {
    getIO().to(userChannel(userId)).emit(event, payload as never);
  } catch (err) {
    logger.debug({ err, userId, event }, 'Could not deliver friend notification');
  }
}

export async function send(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const fromUserId = getUserId(req);
    const toUserId = req.params.userId as string;
    const { message } = sendRequestSchema.parse(req.body ?? {});

    const result = await friendService.sendRequest(fromUserId, toUserId, message);
    res.status(201).json(result);

    if (result.autoAccepted) {
      // Both sides asked, so both sides get the good news.
      notify(toUserId, 'friend:accepted', result.request);
      notify(fromUserId, 'friend:accepted', result.request);
    } else {
      notify(toUserId, 'friend:request', result.request);
    }
  } catch (err) {
    next(err);
  }
}

export async function accept(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = getUserId(req);
    const request = await friendService.acceptRequest(userId, req.params.requestId as string);
    res.json({ request });

    notify(request.fromUserId, 'friend:accepted', request);
  } catch (err) {
    next(err);
  }
}

export async function decline(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const request = await friendService.declineRequest(
      getUserId(req),
      req.params.requestId as string,
    );
    // The sender is not told. Being declined is not news anyone needs pushed
    // to them, and silence is kinder than a notification.
    res.json({ request });
  } catch (err) {
    next(err);
  }
}

export async function cancel(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json(await friendService.cancelRequest(getUserId(req), req.params.requestId as string));
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { direction, status } = listRequestsSchema.parse(req.query);
    const requests = await friendService.listRequests(getUserId(req), direction, status);
    res.json({ requests, direction, status });
  } catch (err) {
    next(err);
  }
}

export async function friends(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json({ friends: await friendService.listFriends(getUserId(req)) });
  } catch (err) {
    next(err);
  }
}

export async function unfriend(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json(await friendService.unfriend(getUserId(req), req.params.userId as string));
  } catch (err) {
    next(err);
  }
}

/** Drives the badge on the Profile tab. */
export async function pendingCount(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json({ pending: await friendService.countPendingIncoming(getUserId(req)) });
  } catch (err) {
    next(err);
  }
}
