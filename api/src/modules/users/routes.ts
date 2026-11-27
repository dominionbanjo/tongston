import { Router } from 'express';
import { asyncHandler } from '../../core/http/asyncHandler';
import { authenticate } from '../../core/middleware/authenticate';
import { requireRole } from '../../core/middleware/authorize';
import { validate } from '../../core/middleware/validate';
import * as controller from './controller';
import { grantTokensSchema, listUsersQuerySchema, userIdParamSchema } from './schemas';

export const adminRouter = Router();

adminRouter.use(authenticate, requireRole('admin'));

adminRouter.get('/users', validate({ query: listUsersQuerySchema }), asyncHandler(controller.list));

adminRouter.post(
  '/users/:id/tokens',
  validate({ params: userIdParamSchema, body: grantTokensSchema }),
  asyncHandler(controller.grant),
);
