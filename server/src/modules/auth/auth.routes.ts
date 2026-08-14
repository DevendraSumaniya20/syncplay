import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { rateLimit } from '../../middleware/rateLimit';
import { validateBody } from '../../middleware/validate';
import * as controller from './auth.controller';
import { loginSchema, refreshSchema, registerSchema, updateProfileSchema } from './auth.schema';

export const authRouter: Router = Router();

// Credential endpoints are the cheapest thing to brute force — limit by IP.
const credentialLimiter = rateLimit({
  scope: 'auth-credentials',
  limit: 10,
  windowSeconds: 60,
  keyFn: req => req.ip ?? 'unknown',
});

authRouter.post(
  '/register',
  credentialLimiter,
  validateBody(registerSchema),
  controller.register,
);
authRouter.post('/login', credentialLimiter, validateBody(loginSchema), controller.login);
authRouter.post('/refresh', validateBody(refreshSchema), controller.refresh);
authRouter.post('/logout', validateBody(refreshSchema), controller.logout);

authRouter.get('/me', requireAuth, controller.me);
authRouter.patch('/me', requireAuth, validateBody(updateProfileSchema), controller.updateMe);
authRouter.delete('/me', requireAuth, controller.deleteMe);
