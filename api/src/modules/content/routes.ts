import { Router } from 'express';
import { asyncHandler } from '../../core/http/asyncHandler';
import { authenticate } from '../../core/middleware/authenticate';
import { requireRole } from '../../core/middleware/authorize';
import { validate } from '../../core/middleware/validate';
import * as controller from './controller';
import {
  contentIdParamSchema,
  createContentSchema,
  listContentQuerySchema,
  updateContentSchema,
} from './schemas';

export const contentRouter = Router();

contentRouter.use(authenticate);

contentRouter.get(
  '/',
  validate({ query: listContentQuerySchema }),
  asyncHandler(controller.list),
);

contentRouter.get(
  '/:id',
  validate({ params: contentIdParamSchema }),
  asyncHandler(controller.getOne),
);

// Writes: create and delete are admin only, edit allows the creator or an admin
// (the service enforces the ownership half of that rule).
contentRouter.post(
  '/',
  requireRole('admin'),
  validate({ body: createContentSchema }),
  asyncHandler(controller.create),
);

contentRouter.patch(
  '/:id',
  validate({ params: contentIdParamSchema, body: updateContentSchema }),
  asyncHandler(controller.update),
);

contentRouter.delete(
  '/:id',
  requireRole('admin'),
  validate({ params: contentIdParamSchema }),
  asyncHandler(controller.remove),
);
