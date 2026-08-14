import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/error';
import { authRouter } from './modules/auth/auth.routes';
import { roomRouter } from './modules/rooms/room.routes';
import { feedRouter, userRouter } from './modules/social/follow.routes';
import { logger } from './utils/logger';

export function createApp(): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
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
  app.use('/api/v1/feed', feedRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
