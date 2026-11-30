import { Router } from 'express';
import { asyncHandler } from '../../core/http/asyncHandler';
import { authenticate } from '../../core/middleware/authenticate';
import { loginLimiter, refreshLimiter, registerLimiter } from '../../core/middleware/rateLimit';
import { validate } from '../../core/middleware/validate';
import * as controller from './controller';
import { loginSchema, refreshSchema, registerSchema, firebaseSchema } from './schemas';

export const authRouter = Router();

authRouter.post('/register', registerLimiter, validate({ body: registerSchema }), asyncHandler(controller.register));
authRouter.post('/login', loginLimiter, validate({ body: loginSchema }), asyncHandler(controller.login));
authRouter.post(
  '/firebase',
  loginLimiter,
  validate({ body: firebaseSchema }),
  asyncHandler(controller.firebase),
);
authRouter.post('/refresh', refreshLimiter, validate({ body: refreshSchema }), asyncHandler(controller.refresh));
authRouter.get('/me', authenticate, asyncHandler(controller.me));
