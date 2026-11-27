import { Router } from 'express';
import { cacheResponse } from '../../core/cache';
import { asyncHandler } from '../../core/http/asyncHandler';
import { authenticate } from '../../core/middleware/authenticate';
import { requireRole } from '../../core/middleware/authorize';
import { adminLimiter } from '../../core/middleware/rateLimit';
import { validate } from '../../core/middleware/validate';
import { adminTokensRouter } from '../tokens/routes';
import * as controller from './controller';
import { grantTokensSchema, listUsersQuerySchema, userIdParamSchema } from './schemas';

export const adminRouter = Router();

adminRouter.use(authenticate, requireRole('admin'), adminLimiter);

adminRouter.use('/tokens', adminTokensRouter);

adminRouter.get('/users', cacheResponse(20_000), validate({ query: listUsersQuerySchema }), asyncHandler(controller.list));

adminRouter.post(
  '/users/:id/tokens',
  validate({ params: userIdParamSchema, body: grantTokensSchema }),
  asyncHandler(controller.grant),
);
