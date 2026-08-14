import http from 'node:http';
import { createApp } from './app';
import { env } from './config/env';
import { disconnectPrisma, prisma } from './database/prisma';
import { disconnectRedis, redis } from './redis/client';
import { closeSocketServer, createSocketServer } from './sockets/socket.server';
import { logger } from './utils/logger';

async function main(): Promise<void> {
  await prisma.$queryRaw`SELECT 1`;
  await redis.ping();
  logger.info('PostgreSQL and Redis reachable');

  const httpServer = http.createServer(createApp());
  createSocketServer(httpServer);

  httpServer.listen(env.PORT, () => {
    logger.info(
      `SyncPlay server listening on http://localhost:${env.PORT} (${env.NODE_ENV})`,
    );
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down');

    await closeSocketServer();
    await new Promise<void>(resolve => httpServer.close(() => resolve()));
    await disconnectPrisma();
    await disconnectRedis();

    logger.info('Shutdown complete');
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch(err => {
  logger.error({ err }, 'Failed to start server');
  process.exit(1);
});
