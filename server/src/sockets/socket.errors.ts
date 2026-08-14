import { ZodError } from 'zod';
import { AppError } from '../utils/errors';
import { logger } from '../utils/logger';
import type { Ack, SocketErrorPayload } from './socket.events';
import type { AppSocket } from './socket.types';

/**
 * Turns whatever a handler threw into a payload the client can act on.
 *
 * Zod errors matter here: bad input from a client is a 400, not a server
 * fault. Letting them fall through to the generic branch tells the user
 * "something went wrong" when the truth is "that position is not a number",
 * and buries a real error-level log line for every fat-fingered request.
 */
export function toSocketError(err: unknown): SocketErrorPayload {
  if (err instanceof AppError) {
    return { code: err.code, message: err.message };
  }

  if (err instanceof ZodError) {
    const first = err.issues[0];
    const field = first?.path.join('.');
    return {
      code: 'VALIDATION_FAILED',
      message: first ? `${field ? `${field}: ` : ''}${first.message}` : 'Invalid request',
    };
  }

  logger.error({ err }, 'Socket handler failed');
  return { code: 'INTERNAL_ERROR', message: 'Something went wrong' };
}

/** Answers the ack when there is one, otherwise emits room:error. */
export function failSocket<T>(ack: Ack<T> | undefined, socket: AppSocket, err: unknown): void {
  const payload = toSocketError(err);
  if (ack) ack({ ok: false, error: payload });
  else socket.emit('room:error', payload);
}
