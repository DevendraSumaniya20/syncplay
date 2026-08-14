import pino from 'pino';
import { env, isProd } from '../config/env';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : isProd ? 'info' : 'debug',
  ...(isProd
    ? {}
    : {
        transport: {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'HH:MM:ss',
            // The message already carries method, path, status and timing —
            // printing the objects again turns the log into a wall.
            ignore: 'pid,hostname,req,res,responseTime,reqId',
          },
        },
      }),
});
