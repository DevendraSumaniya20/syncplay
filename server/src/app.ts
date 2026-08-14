import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/error';
import { authRouter } from './modules/auth/auth.routes';
import { conversationRouter } from './modules/messages/dm.routes';
import { roomRouter } from './modules/rooms/room.routes';
import { feedRouter, friendRequestRouter, userRouter } from './modules/social/follow.routes';
import { AVATAR_DIR, AVATAR_URL_PREFIX } from './modules/users/avatar.upload';
import { logger } from './utils/logger';

export function createApp(): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      // Avatars are meant to be loaded by the app from a different origin than
      // the one serving them; helmet's same-origin default would block that.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(
    cors({
      origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(','),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '100kb' }));
  // One readable line per request. The default serializers dump every header,
  // which buries the thing you actually watch a log for.
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: req => req.url === '/health' },
      customSuccessMessage: (req, res, responseTime) =>
        `${req.method} ${req.url} → ${res.statusCode} (${responseTime}ms)`,
      customErrorMessage: (req, res, err) =>
        `${req.method} ${req.url} → ${res.statusCode} ${err.message}`,
    }),
  );

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', serverTime: Date.now() });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/rooms', roomRouter);
  app.use('/api/v1/users', userRouter);
  app.use('/api/v1/friend-requests', friendRequestRouter);
  app.use('/api/v1/conversations', conversationRouter);
  app.use('/api/v1/feed', feedRouter);

  /*
   * Avatars, served straight off disk.
   *
   * Unauthenticated on purpose: an avatar is shown next to a name in a member
   * list, and putting it behind a bearer token would mean every <Image> in the
   * app needs custom headers. The filenames are random UUIDs, so the URL is not
   * guessable, and nothing else lives in this directory.
   */
  app.use(
    AVATAR_URL_PREFIX,
    express.static(AVATAR_DIR, {
      maxAge: '7d',
      // The file is whatever was uploaded; never let a browser re-interpret it.
      setHeaders: res => res.setHeader('X-Content-Type-Options', 'nosniff'),
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
